# Fourth Seat database operations

Run `node --test tests/db-operations.test.mjs tests/schema.test.mjs` from the project root. Each test suite creates an in-memory PostgreSQL instance. The RPC suite creates disposable roles and a test-only subject stub, then loads [the design schema](../replica/schema.sql) and [operations.sql](operations.sql). Never install the test authentication stub in Supabase. No hosted service or migration runner is required.

## Access boundary

The database owner installs the SQL contract once in an isolated database. The private seat schema keeps row-level security enabled with no client policies or direct grants. Eight fixed-search-path functions in public in the operations module receive execute grants for the authenticated role. Each derives the actor from the trusted auth.uid() function and checks active adult eligibility. The caller never supplies an acting player ID. Expect a trusted session gateway and the default PostgreSQL read-committed isolation level.

| Function | Behavior |
| --- | --- |
| fs_roster | Four ordered positions, safe attendee traits, version and readiness. Only the holder sees their deadline. |
| fs_share_plan | Read the public venue, schedule, version and confirmed display names in one snapshot. Only an eligible confirmed participant can request it. The client repeats this read before handing reviewed text to the OS. No share event is stored. |
| fs_seat | Request, confirm or leave with the last seen pod version and request UUID. Requests supply a deck ID owned by the actor, style, experience and teaching role. Confirm and leave may omit intent. Refresh on conflict. A leave returns a receipt even for a hidden pod. |
| fs_set_presence | Supply area, request UUID, owned deck and intent to publish for two hours. Pass a null area and fresh request UUID to stop. A replay cannot restore withdrawn visibility or extend an existing term. |
| fs_presence | At most 100 currently visible profile previews in a chosen area. No device position, private deck names or precise ranges. |
| fs_safety | Supply a request UUID and one target. Hide, restore or report a pod or player. Block and unblock a player. A table's block action must show the organizer and pass that person ID. Confirm departure before passing acknowledge_leave for shared games. A pod hide is a separate action. Report receipts are caller request IDs. |
| fs_send, fs_chat | Current confirmed members only. Up to 20 sends per minute and 100 recent messages per read. Blocked senders are filtered. |

Use a fresh request UUID per user action and reuse it only for an identical retry within 24 hours. Deduplication never stores a complete response. Presence retry metadata omits the area. A player cannot assign a different person's seat. The pod row lock serializes claimants. Safety changes take the exclusive counterpart of a shared advisory lock used during seat writes and chat sends. A host departure cancels the table because the schema has no record of successor consent.

## Remaining integration checks

The tests exercise sequential competing claims on a single connection. Repeat last-seat contention and concurrent block changes on separate database connections before claiming race coverage. Test Supabase Auth, RPC type exposure, grants and realtime invalidation end to end. The app still needs to clear presence on sign-out, discard stale caches immediately and refresh at expiry. Schedule owner-only seat.expire() each minute for expired holds, invitations, presence and request IDs. No job was scheduled here. Longer-term message, report and event cleanup, account erasure, disabling-account seat cleanup, moderation workflows, discovery pagination, client wiring and HTTP error translation remain separate work. No live database was changed.

## Additional modules

The test installation order is replica/schema.sql, supabase/operations.sql, supabase/catalog.sql, supabase/events.sql and supabase/account.sql. Install once into an isolated empty environment with the platform auth schema. No service credential belongs in a client bundle. The client uses only a URL and a publishable key.

Catalog adds verified profiles, deck versions, public venue discovery, hosting and plans. Events adds venue-local weekly dates, per-occurrence attendance, invitations and RSVP operations. Account actions require a fresh one-use ticket issued only by a trusted worker after reauthentication. A privileged worker must revoke provider sessions, erase the provider identity and verify cleanup. Do not expose ticket generation to the app.

Schedule seat.expire() once per minute and seat.maintain_accounts() daily through an owner-controlled scheduler after deployment approval. The latter includes recurring-date refresh. No jobs or servers are running as part of these tests. See docs/race-results.md for the two-connection local contention check. A real identity provider, deletion worker, access-control review, backup retention and realtime integration tests remain open.

## Optional discovery updates

See [public venue discovery](../docs/venue-atlas.md). The optional discovery-realtime.sql module assumes the provider-managed realtime schema and enabled row-level security. Review existing policies and private-channel settings in an approved environment first. The app uses private area topics and periodic refresh. The RPCs remain authoritative. The connected discovery reader now expects paired nullable area coordinates and a bounded valid_ms on each presence preview. Apply the current schema and functions together in a fresh isolated database. No migrations have run against an existing hosted instance.
