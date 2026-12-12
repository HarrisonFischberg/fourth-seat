# Fourth Seat · Proposed engineering blueprint

Owner approved this blueprint and delegated design selection to Codex. Publication remains separate. Scope comes from the [approved flow inventory](../replica/recon.md) and [feature matrix](../replica/features.csv).

## First playable journey

A signed-in adult with a saved bracket 2 deck browses public venues by typed area, sees a social table with three confirmed players, checks the roster and asks for the fourth seat. The server holds that seat for five minutes. The player confirms, sees four commitments and opens the dated plan. Another player leaving reopens the table instantly. A request, an invitation and a weekly RSVP never imply consent to play. The first demo uses four synthetic accounts and a conspicuous demo label. Only integrated cross-device checks qualify the live feature.

## Technology and ownership

- Expo SDK 58, React Native 0.88 and strict TypeScript for Android phones and iPhones. Share matching, state and screens while using native navigation, controls and accessibility. Flutter would introduce a separate Dart toolchain while Expo, Node and the native project generator already work here.
- One Supabase project for Postgres, Auth and private Realtime. Use local services with captured mail first. Relational constraints and transactional seat allocation suit this workload. A document store would require more application logic to correlate seats, mutual blocks and dated groups. No hosted project, delivery service or billing setup authorized.
- MapLibre Native with local synthetic geography and original styling in the demo. Public venue coordinates only. A real searchable store directory is a pilot blocker. Google Maps plus Places requires separate billing approval. Never load Places data onto another provider’s map. Evaluate independently supplied participating venues if billing remains unavailable. See [costs and terms](vendor-research.md).
- Start with deck nicknames and self-reported bracket numbers. No external card downloads, AI, analytics, payments, advertising or push SDK. See [rights review](brand-and-card-research.md). Do not add content providers without review.
- Expo SecureStore holds session material and a per-account cache key. Expo SQLite with SQLCipher holds saved decks, unsynced edits and minimal confirmed plans. Exclude from backups, keep other players’ names and chat out of persistent plans, label offline timestamps and purge at sign-out. Native share receives only the reviewed plan, public address, time and allowed display names. Restrict sharing to a fresh roster. System location is optional and foreground-only. No background requests, camera, microphone or media library.
- Supabase Auth receives the sign-in address and auth events. Postgres receives limited adult profile, game, message and safety records. Realtime carries opaque invalidations over authorized channels. Neither service receives device coordinates. Map rendering, fixture filtering and bracket comparison run locally. The [data inventory](data-inventory.md) specifies proposed deletion windows. Validate infrastructure logs, account export and backups separately.

## Storage and access

[Schema contract](../replica/schema.sql) defines columns, types, checks, indexes and delete rules. Plain client roles have no direct table privileges. Service operations derive identity from a verified session, recheck eligibility, restrict returned fields and record updated_at on writes. Use narrowly granted functions with a fixed search path. Keep administrative credentials outside the phone. A disabled account receives no live data.

| Records | Authorization and lifecycle |
| --- | --- |
| players, decks, favorites | Self only. Limited name and selected game traits projected to eligible preview viewers. Never return email or deck inventory. Validate adult eligibility before creating a player. Remove disabled profiles from discovery immediately. |
| areas, venues | Read approved public entries for signed-in adults. Operator imports only with provenance and venue time zone. Require public-place review before allowing pod creation. |
| presence | Owner can start or stop. Other adults receive only broad area, selected game traits and permitted profile preview. Store server time, never client start time. Deny expired rows on read, delete every minute, drop on explicit stop and sign-out. No history, logging, replay or backup of personal location. Verify unlogged storage and recovery behavior on the chosen host. |
| invitations | Host creates. Only recipient and host see status. Expire at start or after 24 hours, whichever is sooner. Revoke on blocks, cancel or join. No seat allocation. |
| pods, seats | Eligible viewers get redacted roster and seat states. Host edits schedule only before commitments. Later changes require a new invitation. Each player claims or leaves only their own seat. Creator leaving transfers to earliest consenting confirmed member or cancels. Keep other commitments unchanged. |
| choices, reports | Owner manages blocks and hides. Block acts both ways. A table block labels the organizer and hides the table. If two members block one another, warn before removing the blocking player's own seat, clear chat and revoke mutual visibility atomically. Reports accept one verified target and minimum evidence. Only moderation staff read the queue. Preserve a receipt without disclosing the reporter. Delete 30 days after closure subject to review. |
| messages | Confirmed current members only, with block enforcement on fetch, subscribe and send. Plain text, length and rate limits. Delete with game records seven days after end or cancellation. |
| groups, occurrences, rsvps | Public game nights visible to eligible adults subject to blocks. Owner schedules in venue time. Each player writes their own RSVP for each date. Expose counts and permitted attendee previews only. Create individual pods per date as needed. |
| requests, pilot_totals | Server-only deduplication records for 24 hours, no cached private responses. Reauthorize retries. Count each eligible pod once after all four confirmed members separately attest play after the scheduled start. Persist only regional daily totals. No tracking visits. |

Apply player blocks before ranking, joining, roster preview, invitations and communication. Hide filters only the viewer's discovery results. Revoke local results and membership access on any change. Test every path with an unrelated account. On deletion, revoke sessions first, clear presence and devices on contact, transfer or cancel hosted plans, erase owned records and handle limited report exceptions under review.

## Match decisions

Use explicit time windows for now, later today or a chosen time. Require overlap, available capacity, compatible style and bracket, the selected travel limit to the public venue and no blocked pairs. A learner can match a volunteer teacher. Require a teacher before a teaching pod becomes ready. Prefer matching experience, saved venues, more filled seats and earlier starts, then stable ID. Display each reason. Expose incompatible results only after an explicit filter change. A proposed group needs individual acceptance. Use venue distance calculated on device rather than another player's distance. Without GPS, label the typed area's origin. Never reveal a person's travel range.

## API contract

Use managed Auth plus JSON operations under /v1. Except session initiation and verification all operations require a valid session. Account completion and sign-out may precede adult verification. The remaining operations require an active adult account. Changes use a request UUID and version where applicable. Use UTC ISO timestamps, UUID identifiers, opaque pagination cursors, capped page sizes and server time in responses. Return structured errors with code, retryability and safe message. Reject invalid fields (400), expired sessions (401), ineligible access (403), hidden or missing targets (404), conflicts (409), expired holds (410), throttling (429) and temporary failure (503). No offline retries for live actions.

| # | Operation | Body or query → result | Additional check or failure |
| --- | --- | --- | --- |
| 1 | POST session/start | email → generic delivery state | Public, throttle, local capture only |
| 2 | POST session/verify | email, code → session | Public, single use and expiry |
| 3 | DELETE session | device session → revoked | Delete presence and local state |
| 4 | PUT me | adult attestation, policy version, name, defaults, favorites → private profile | Self, refuse underage |
| 5 | GET me | — → profile, preferences, choices | Self |
| 6 | GET decks | cursor → deck versions | Owner |
| 7 | PUT decks/{id} | nickname, bracket, create or expected version → saved deck | Owner, conflict exposes current version to owner only |
| 8 | DELETE decks/{id} | version → removed | Owner, leave seat snapshot intact |
| 9 | GET nearby | area, time window, cursor → venues, open pods, opt-in area previews | Redacted, apply local distance filter |
| 10 | PUT presence | area, selected intent → expiry | Explicit start only, retries never extend |
| 11 | DELETE presence | — → stopped | Self, idempotent |
| 12 | POST pods | venue, times, intent, optional occurrence → table | Approved venue, organizer holds own seat |
| 13 | GET pods/{id} | — → version, roster, readiness, allowable actions | Reject hidden or blocked access |
| 14 | POST pods/{id}/seat | request, confirm or leave, version, intent → roster | Self, lock pod, validate intent and hold |
| 15 | POST pods/{id}/invite | permitted profile ID → pending invitation | Host, consent required. Deliver via in-app inbox, no reservation |
| 16 | GET plans | date range → confirmed games and invitations | Self |
| 17 | GET pods/{id}/chat | cursor → permitted messages | Current member |
| 18 | POST pods/{id}/chat | text → message | Current member, deduplicate |
| 19 | POST safety | action, target type and ID, optional reason and excerpt → receipt | Block, unblock, report, hide or restore. Validate target and scope |
| 20 | GET groups | area, date range → series, occurrences, RSVP counts | Apply visibility |
| 21 | POST groups | create, stop, cancel date or RSVP with corresponding details → updated date or series | Organizer controls schedule. RSVP self only |
| 22 | POST pods/{id}/played | yes → recorded | Confirmed member after start, never canceled |
| 23 | POST me/export | — → private export | Reauthenticate. Exclude others’ records |
| 24 | DELETE me | confirmation → deletion receipt | Reauthenticate, revoke immediately |

## Reliability and operating limits

Lock a pod row before releasing expired holds and checking capacity. Confirm in one transaction. Derive readiness from four unique confirmed seats and an active game. A failed or stale request refreshes the roster. Never replace an existing confirmed player silently. A five-minute hold expires on server time. Enforce expiry during reads and writes even if the one-minute cleanup worker is delayed. Invalidate after commit. Show stale state offline and re-fetch on foreground, reconnect and expiry. For offline decks use a per-account outbox, compare versions, present conflicts and reject updates to deleted records.

Generate eight weeks of dates ahead, refreshing daily in each venue’s IANA zone. Preserve wall time across daylight changes. Ask the organizer to resolve ambiguous or nonexistent local times. Stop future generation on cancellation. Daily jobs purge expired invitations, occurrences, reports and retry keys. No external webhooks or notification emails in the demo.

## Layout and state

- index.ts and App.tsx bootstrap the phone app. src/navigation owns native stacks and deep links.
- src/features groups account, discovery, tables, decks, groups, chat and safety. src/ui holds approved tokens and reusable native controls.
- src/domain contains pure compatibility, time and roster rules. src/data uses separate fixture and live adapters. Keep fixtures out of release builds.
- Server owns membership, time, eligibility, permissions and conflict versions. React state owns filters, forms, selected map venue and transient display. Local encrypted storage owns offline drafts and dated plan snapshots.
- supabase holds reviewed migrations, scoped operations, policies and synthetic seeds. tests covers contracts and native flows. Production keys and real people never enter tests or Git.

## Validation and permission boundary

[Eleven verification cases](verification-plan.md) cover the two platforms. Proposed physical-device budgets for a release build are median usable cold launch within 2.5 seconds, p95 map/list change within 500 ms with 100 venues, under 5% dropped animation frames, p95 online roster refresh within two seconds on controlled Wi-Fi, and zero crashes or unexpected demo network calls. Record peak memory and check for sustained growth over repeated navigation. Real-device results and architecture assumptions remain unverified.

Blueprint approval authorizes local concept prototypes with synthetic data. Select a design separately before building all screens. No new paid services, production permissions, accounts, hooks or publishing. Request foreground location only when the player asks to use it. A separate two-hour opt-in controls appearance. A typed area works without either permission.

## Scope scoring and later work

Scores run from 0 to 3 for evidence, player impact, ease of delivery and fit with a confirmed four-person game. Higher ease means less effort. Safety, eligibility and accessibility apply from the first slice regardless of score.

| Feature | Evidence | Impact | Ease | Fit | Total |
| --- | --- | --- | --- | --- | --- |
| Four seat commitments |3|3|2|3|11|
| Leaving a table |3|3|2|3|11|
| Game preferences |3|3|2|3|11|
| Saved decks |3|3|2|3|11|
| Attendee preview |3|3|2|3|11|
| Confirmed plans |3|3|2|3|11|
| Player defaults |3|2|3|3|11|
| Adult sign-in |3|3|1|3|10|
| Venue discovery |3|3|1|3|10|
| Explainable matching |3|3|1|3|10|
| Partial pods |3|3|1|3|10|
| Block, report and hide |3|3|1|3|10|
| Accessible native interaction |3|3|1|3|10|
| Live availability |3|3|1|3|10|
| Pod chat |3|2|2|2|9|
| Account controls |3|3|1|2|9|
| Date-specific RSVP |3|2|2|2|9|
| Share plans |3|2|2|2|9|
| Weekly groups |3|2|1|2|8|
| Offline editing |3|2|1|2|8|
| Pilot attendance |2|2|2|2|8|

**First slice** covers entry, defaults, a saved deck, public venue discovery, matching, seat commitments, safety and plans. Use seeded partial pods first. **Later within v1** add hosting and invitations, timed visibility, offline editing, chat, sharing, account controls, recurring dates and attendance measurement. All remain required before engineering completion. Other four-player formats are outside v1.
