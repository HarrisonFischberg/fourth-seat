# Fourth Seat architecture proposal

One native TypeScript application, one Postgres database and a private event channel for refresh hints. The [schema contract](schema.sql) defines 17 tables in an unexposed schema. No migration has run against a real service. Use the [blueprint](../docs/blueprint.md) for the 24 proposed operations and access rules.

## Build order and boundaries

| Screens | Decision | Storage and operations |
| --- | --- | --- |
| S01–S03 | Establish an adult account, defaults and selected deck | players, decks, favorites. Session, account and deck operations |
| S04–S10, S12 | Find one public venue, inspect a partial table, hold the last seat, confirm, then release | areas, venues, pods, seats, invitations, requests, choices, reports. Discovery, pod, safety and plan operations |
| S04, S14 | Optional local discovery with expiry | presence. Area publication and withdrawal |
| S03, S11–S12 | Reconcile offline edits, coordinate and share | messages, decks and local encrypted cache. Changes, chat and plan operations |
| S13 | Repeat game nights in venue time | groups, occurrences, rsvps. Schedule and date operations |
| S12, S15 | Count actual play and support account controls | pilot_totals and all account-owned records. Attendance, export and erasure |

## Three risks to resolve before a pilot

1. **Two players want the last seat.** Lock the pod before reading capacity, clear expired holds and check version. Reject a second writer with a refreshed roster. Idempotency keys handle lost responses. Four numbered positions and unique players form the final database boundary. Use separate connections to prove concurrency.
2. **An old client still shows someone.** Enforce visibility and blocks on every read. A region update sends an invalidation only. Strip stale results immediately on disconnect. Avoid durable subscriptions carrying people or chat content. Never distribute exact player positions.
3. **Offline edits revive deleted data.** Distinguish creation and revision. Require an existing owner record at the expected version for revision. Preserve conflicting drafts locally. Clear private material on logout and revalidate before sync. A stale request cannot recreate an absent deck.

## Verification boundary

Run npm test to check table constraints and default-deny reads in embedded PostgreSQL. Account verification, transactional operations, expiration jobs, realtime permissions, parallel sessions and device privacy require separate integration evidence.
