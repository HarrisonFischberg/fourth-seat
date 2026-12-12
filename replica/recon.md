# Fourth Seat · Android and iPhone

Approved scope, 12 December 2026. Help adults form four-player groups for in-person Commander games. Count ten local pods that actually play in the first thirty days as the pilot goal. Invitations, RSVPs and full rosters alone do not establish attendance.

## Sources and confidence

| Evidence | Supports | Limit |
| --- | --- | --- |
| Approved intake and comparison | Player needs, safety constraints, discovery and seat decisions | Choices for this product |
| A · public instructions | Four participants and table invitations | No verified automatic matching |
| B · public event details | Venue, date and capacity | No verified preference queue |
| C · public help and listings | Map discovery, weekly repetition, attendance states | No evidence of live human tracking |
| C · individual public reviews | Risk of lost seats, no-shows and hard-to-find plans | Anecdotal only |

## Core loop

Pick a deck and preferences, find a compatible open seat at a public place, preview the group, commit and travel once all four confirm.

## Screens

These are proposed native surfaces. Every remote surface needs loading, empty, error with retry, stale and offline treatment. Live commitments require connectivity. Display text and accessibility labels for every state.

| ID | Screen | Entry | Purpose | Key components | Required states |
| --- | --- | --- | --- | --- | --- |
| S01 | Welcome | Launch | Explain independent status, eligibility and sign-in | Adult gate, policy links, sign-in | Ineligible, signed out, expired session |
| S02 | Player setup | S01 or S15 | Save defaults | Name, experience, teaching, style, travel and store choices | Incomplete, saved |
| S03 | Decks | S04 or S15 | Choose or edit several decks | Nickname, bracket picker, sync badge | Empty, pending, conflict, deleted elsewhere |
| S04 | Find a game | Main navigation | Discover stores and pods by area | Search, venue map, equivalent list, match reasons, visibility control | No location permission, no matches, stale, demo |
| S05 | Game preferences | S04 or S08 | Override defaults for one game | Deck, experience, style, teaching intent, time, range, stores | Invalid time, no deck, saved |
| S06 | Public venue | S04 | Review venue and open games | Address, provenance, upcoming times, seat counts | No games, unverified play space |
| S07 | Table | S04, S06, S12 or S13 | Decide whether to commit | Four seats, limited attendee previews, time, venue, safety menu | Open, requested, confirmed, ready, reopened, canceled |
| S08 | Organize | S04 or S06 | Create or fill a partial group | Public venue, date, preferences, invitations | Solo organizer, two or three present, full |
| S09 | Player preview | S04 or S07 | Review relevant traits | Display name, experience, play intent, chosen bracket, safety menu | Unavailable, hidden, blocked |
| S10 | Safety | Every S07 or S09 | Block, report or hide | Target summary, reason, confirmation, undo where safe | Submitted, retry, restricted |
| S11 | Pod chat | S07 | Coordinate with tablemates | Message list, composer, safety actions | Member only, removed, failed send |
| S12 | My plans | Main navigation | Check the next confirmed plan quickly | Date, public venue, readiness, share preview, cancel | Last synced, changed, canceled, complete |
| S13 | Groups and dates | Main navigation | Find or run weekly game nights | Group, recurrence, local date, RSVP, pod roster | Going, canceled date, series changed |
| S14 | Area visibility | S04 or S15 | Choose temporary discoverability | Area preview, expiry, stop control | Off by default, active, expired, offline |
| S15 | Account | Main navigation | Manage privacy and account | Defaults, hidden targets, blocks, export, deletion, sign-out | Pending deletion, signed out |

## Flows

Tap counts are design targets for returning users with saved defaults, excluding typing, system dialogs and other players' responses. Actual counts remain unmeasured.

| ID | Goal | Path | Target | Edge case |
| --- | --- | --- | --- | --- |
| F01 | First eligible visit | S01 → S02 → S03 → S04 | Measure at prototype | Denied location still permits area search |
| F02 | Find and confirm | S04 → S07 → request → confirm | 3 taps | Two people request the last seat. Only one succeeds |
| F03 | Bring a different deck | S04 → S05 → S03 → S05 → S04 | 5 taps | Do not silently change saved defaults |
| F04 | Fill a partial pod | S06 → S08 → S07 | 4 taps | Invitees confirm their own seats. Cancellation reopens one |
| F05 | Show availability | S04 → S14 → S04 | 2 taps with saved area | Expiry and reconnect never renew visibility |
| F06 | Protect a player | S07 or S09 → S10 | 3 taps to block | Remove access in both directions, including cached results and chat |
| F07 | Coordinate and share | S12 → S07 → S11 or S12 → share preview | 2 taps to chat | Offline plan is dated. External copy cannot be recalled |
| F08 | Return next week | S13 → choose date → RSVP → S07 | 3 taps to roster | Honor venue time zone and daylight changes. RSVP applies once |
| F09 | Edit offline | S03 → edit → save → sync | 3 taps | Resolve a conflicting remote change without restoring deleted data |
| F10 | Withdraw | S12 → S07 → leave | 3 taps | Notify remaining players and revoke departed member chat access |

## Components

| Component | Variants and states | Screens |
| --- | --- | --- |
| Action control | Primary, secondary, destructive, focused, pressed, disabled, busy | All |
| Venue summary | Map selection and list row with public address, next start and open seats | S04, S06, S12 |
| Seat roster | Four named positions with status in text, accessible order and optional preview | S07, S08, S13 |
| Preference selector | Defaults or one game, selected and unavailable | S02, S03, S05, S08 |
| Date and time control | Now, later today, scheduled, weekly in venue time | S05, S08, S13 |
| Safety menu | Player and pod targets with named scope | S07, S09, S10, S11 |
| Freshness notice | Last successful sync, expired, retry or edit conflict | S03, S04, S07, S11, S12, S14 |

## Inferred data model

Candidate entities for architecture review. Confidence reflects the product requirement, not an observed implementation.

| Entity | Fields and relationships | Evidence | Confidence |
| --- | --- | --- | --- |
| Player | Identity, adult eligibility, display name, defaults | S01, S02 | High |
| Deck | Owner, nickname, bracket 1–5, edit version | S03 | High |
| Game intent | Player, deck, experience, style, teaching role, time, radius, preferred venues | S05 | High |
| Venue | Public name, address, point, time zone, provenance | S06 | High |
| Presence | One broad area per opted-in player, expiry, no history | S14 | High |
| Pod | Organizer, venue, start and end, optional event date, state | S07, S08 | High |
| Seat | Pod, position 1–4, player, intent snapshot, commitment state | S07 | High |
| Message | Pod, sender, text, time | S11 | High |
| Group | Organizer, name, venue, weekly schedule | S13 | High |
| Occurrence | Group, local date, start, end, cancellation | S13 | High |
| RSVP | Occurrence, player, attendance intent, optional attendance outcome | S12, S13 | Medium |
| Safety choice | Owner, player or pod target, block or hide | S10, S15 | High |
| Report | Reporter, target, reason, limited evidence, review status | S10 | High |

## Matching and safety boundaries

Experience choices cover new or learning, casual, experienced and competitive. Game types cover relaxed social play, big slow decks, focused high power, competitive play, teaching, preconstructed decks and theme nights. Distinguish learners from volunteer teachers. Brackets are self-reported as 1 Exhibition, 2 Core, 3 Upgraded, 4 Optimized and 5 cEDH. Explain shared traits and differences. Keep the proposed time, travel limits and bracket explicit. Only broaden criteria on request.

Propose a compatible venue and group when players are available. Never auto-confirm. Keep pending requests distinct from commitments. Enforce four distinct players and protect existing commitments. Preserve a confirmed seat through unrelated joins. Reset readiness if a player leaves. Treat a weekly RSVP separately from claiming a seat.

Never display an individual's position or exact distance. Use an area label and broad region. Keep the discovery permission independent from publishing. Visibility expires after two hours at most and ends on opt-out or sign-out. No location history. Show only eligible users limited previews. On pod actions, identify whether the user blocks the organizer, reports the pod or hides that table. Prevent blocked pairings and revoke stale access. Confirm the external sharing payload before handing it to the system.

## Size and exclusions

15 screens, 10 flows, 13 candidate entities. Size L. Main risks are concurrent commitments, expiring privacy permissions and offline reconciliation. Native accessibility and textual alternatives apply across the entire product. Use independent dark visuals with rich accents and no borrowed assets.

Exclude live video, trading, selling, prize competition, ads, payments, other formats, tablets, watches and web. Use synthetic fixtures until authorized data and services are available. Do not import another service's players, art, directory or private content.

## Feature matrix

21 must-have rows and six explicit exclusions. The original column denotes documented precedent for a general pattern, never proof of the complete proposed behavior. All implementation statuses start unverified.
