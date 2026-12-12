# Fourth Seat · Delivery plan

The intake and comparison are approved. The [blueprint](docs/blueprint.md) is approved. Android phones first, then iPhone. Target ten played local games in the first 30 pilot days, measured separately from reservations. No pilot is running.

## Product and design decision

Help an adult find three compatible players, confirm four individual seats at a public venue and coordinate a game. The [feature matrix](replica/features.csv) contains 21 required capabilities. Public research supported four participants, venue information and recurring dates. Automatic matching remains an original product decision. REA was unavailable. See [evidence limits](docs/rea-findings.md).

After blueprint approval, compare three original native dark directions using identical data. Each should show S04 discovery, S07 a table with three confirmed seats, and the request, confirmation and S12 plan states. Include the equivalent list, large text, no-GPS path and safety menu. Compare legibility, time to a confident decision, reachability, feedback and accessible contrast. Select and document the strongest direction under delegated authority before extracting a common system.

Exclude web, tablet, watches, other formats, video, trading, sales, prizes, payments, ads, proprietary assets and player imports. Preserve the $0 cap, no publication and explicit approvals.

## Ordered tasks

The [activity log](activity.md) records completed work and remaining checks. The [offline library](docs/offline-library.md) covers the current implementation of tasks 08 and 11. Full cross-platform acceptance remains open. V numbers refer to [verification cases](docs/verification-plan.md). Commands are intended checks to add with each task. A test that has yet to be written cannot establish completion. Run npm run typecheck and npm test for each code change, plus npm run android and npm run ios for native milestones. Record exact hardware, fixture state and screenshots.

| ID | Depends on | Result required | Verification |
| --- | --- | --- | --- |
| 01 | Blueprint approval | Three isolated concept builds on the same fourth-seat flow | Native captures and V02, V10 |
| 02 | Design approval | Document tokens, accessible controls and all interaction states | V10 plus Impeccable critique, extract and polish |
| 03 | 02 | Adult sign-in, private session and logout clear all private UI | V01 |
| 04 | 03 | Save defaults and multiple decks, choose a per-game override | V02 |
| 05 | 04 | Typed area map and list return identical eligible venues with match reasons | V02, V11 |
| 06 | 03 | Isolate profiles, block both ways, hide privately and queue reports | V05, V09 |
| 07 | 05, 06 | Inspect three existing seats, request fourth, confirm or leave without displacement | V03 with independent database connections |
| 08 | 07 | Show dated confirmed plans and refresh on change | V03, V07 |
| 09 | 07 | Host a public pod, invite players and fill two or three occupied seats | V03, invitation and expiry checks |
| 10 | 06, 05 | Opt in to broad-area discovery and stop or expire without a trail | V04 |
| 11 | 04, 08 | Resolve offline deck conflicts and protect per-account cache | V07 |
| 12 | 07 | Confirmed members chat, block and revoke immediately | V05 |
| 13 | 08 | Preview a plan and cancel the system share without sending | V06 |
| 14 | 09 | Schedule a group and generate dates in venue time | V08 |
| 15 | 14 | Scope RSVPs, capacity, roster and chat to one occurrence | V08, V03 |
| 16 | 15 | Count one game only after four separate play attestations | Replay and cancellation checks |
| 17 | 06, 11, 12, 15 | Export, revoke, erase and enforce retention | V09 |
| 18 | 10, 13, 16, 17 | Verify complete native journeys, real provider rights, mixed phones and accessibility | V01–V11 and safeguard evidence |

## Release control

Record all 20 [safeguards](docs/compliance-checklist.md). Tasks 03, 06 and 17 cover privacy, terms, consent, tracking, minimization, adult eligibility and erasure. Tasks 02 and 18 cover interface standards, vendor and asset audits, pricing, claims, contact and communications review. Explicitly justify any exclusions. Complete the [interaction checklist](docs/ux-baseline.md) and resolve [launch blockers](docs/launch-blockers.md). A fixture demonstration cannot certify production readiness. Keep release approval separate.
