# Development log

## 2026-12-12 · Intake approved and discovery started

- Owner approved the recap, $0 cap, no publication and GPT 6.3 Astra Medium across phases. Created a persistent Codex goal and confirmed active status.
- Verified 15 skill installations in the session. Impeccable context reported a greenfield project. Used its init guidance with the approved interview to write PRODUCT.md.
- Ran the new-app scaffold in temporary staging, imported document templates only and preserved this workspace and Git history. No remote or settings changed during staging.
- Found Homebrew OpenJDK 21.0.13.1 and sdkmanager outside the system Java lookup. No adb, Android platform, emulator or AVD found in the inspected SDK paths. Xcode 27.2 listed an iPhone simulator. No app builds yet.
- Opened parallel research on public references, vendor terms and branding. Comparison approval precedes synthesis and blueprint work.

## Discovery evidence

- Reviewed three public sources, vendor pricing and data-use limits, and fan-content constraints. See docs/reference-comparison.md, docs/vendor-research.md and docs/brand-and-card-research.md. Public evidence did not establish automated power matching or a casual game queue at the first two references.
- Wrote a proposed data inventory. No real player or venue data collected. Local-only test fixtures remain the default.
- bash -n ralph/ralph.sh succeeded. An unapproved run exited 2 before launching a worker. A seven-task request exited 64. This verifies the guard checks only. No fresh worker session ran.
- Awaiting independent comparison, project configuration and private backup decisions. No code build, deployment, account setup or spending.

## Venue discovery follow-up

Checked the published usage constraints for two open regional datasets. Public Overpass is unsuitable as a consumer app backend. Regional files merit an offline coverage evaluation if approved. No new service or implementation was enabled. See docs/vendor-research.md.

## Comparison approved · local setup and blueprint

- Owner approved the comparison, private HarrisonFischberg/fourth-seat repository and project-local configuration plus free Android tools. Verified GitHub visibility PRIVATE and main at 3ef8617 after the first push.
- Prepared clean-room inventory (15 screens, 10 flows, 21 required capabilities, six exclusions). Replica Brand sweep found no supplied reference names or domains under replica. No downloaded reference product assets or source repositories were used.
- npm run check:deps passed. Generated disposable Android and iPhone projects with Expo prebuild --no-install. Removed storage and overlay permissions and verified removal directives alongside microphone, camera and background location. Confirmed the generated Xcode phone family. No app entry screen exists yet. No native compilation, typecheck of app code or device testing claimed.
- npm test ran five focused checks and their parent in disposable PostgreSQL. All passed for the 17-table draft, including invitation isolation, seat uniqueness, two-hour ceiling, bracket bounds and restricted reads. Concurrency, server behavior and actual client authorization remain unverified.
- Drafted the blueprint, 24-operation API contract, 18-task plan and 11 verification cases. Next gate is blueprint approval before visual concepts. Android SDK license review is an independent owner action.

## 2026-12-12 · Native development

- Owner approved the blueprint and delegated visual selection. The chat's goal record still showed blocked at the start of this work. No global configuration, accepted licenses or hosted services.
- Created three isolated native concept branches locally with the same three fictional venues and a shared seat flow. Used Impeccable context and its native design guidance, UI/UX Pro Max React Native search and the iOS accessibility review guidance. No automatic hooks enabled.
- The existing CocoaPods 1.11 rejected a dependency's visionOS declaration. Installed CocoaPods 1.17 in project-local ignored storage using Homebrew Ruby. pod install completed with 103 pods. Xcode built the native simulator shell for iPhone 17e, iOS 27.2. Debug Metro runs on loopback.
- Exercised 100 paired concurrent seat claims using PostgreSQL 17.12 on a private local socket. All passed, including retries and reopening. See docs/race-results.md. This test has no device or hosted backend in the loop.

## Lantern Atlas · simulator milestone

- User requested a subtly mystical treatment. Created original lantern-guide artwork, warm ivory serif headings, gold and mint details, illustrated woodland portraits and a new icon source. Kept the approved venue-first flow.
- The first iOS test stalled at demo entry during automatic refresh. With CI-mode Metro it passed the flow, but the screenshots revealed a save warning with unsigned simulator output. Signing inside the synced workspace failed with Finder metadata. Moved derived data outside Documents, rebuilt with local simulator signing and reran with a hard restart.
- Xcode 27.2 / iPhone 17e simulator (iOS 27.2), Debug. Journey.testFourthSeat passed with zero failures. It checked adult demo entry, fourth-seat request, confirmation, readiness, absence of the storage warning, termination and relaunch, reopening My plans, and leaving to reopen the seat. Captures under docs/design/screenshots/before-*.png are from the signed simulator. No hosted player or real account was used.
- npm run typecheck and npm test passed, 48 tests including parent suites. Android Expo export emitted a 5.3 MB Hermes bundle with the illustration. No native Android runtime test. The app icon setting needs a new native prebuild for verification.
- Implemented optional Supabase adapters and SQL modules for authentication-dependent catalog, groups, invitations, seat and safety operations, chat, expiry, export and erasure. Verified database fixtures locally. No remote migration, live emails, real identities, billing or external location provider. Connected screens and provider cleanup are not validated end to end.
- Next checks include accessibility, wider journey tests, connected data parity and Android runtime. Keep the goal active.

## Lantern Atlas · discovery accessibility

- Verified the private backup of 91bb81c. Fixed a clipped distance filter and allowed filters and seat details to wrap. When large text needs more room, area selection gets its own line, the List control moves off the map and tab labels use two columns.
- iPhone 17e demo Journey.testFourthSeat passed after the filter change. Journey.testLargeDiscovery initially hit kAXErrorServerNotFound at launch. Rebooting the project simulator restored the test. The first successful run showed mid-word breaks in the area and tabs. After adjusting those layouts the separate Accessibility Large run passed again, including switching to List, returning to Map and opening the table. Inspected large-discovery.png and large-table.png. Smaller devices, VoiceOver and TalkBack remain unverified.
- npm run typecheck and npm test passed (49 tests). The palette check measured 20 solid foreground/background pairs, minimum 7.01 to 1. This excludes artwork, overlays and pressed states. Android Hermes export passed at 5.3 MB. Online Expo dependency validation timed out again. Android runtime and hosted service checks remain open.

## Connected offline library · V07

- Added SQLCipher storage for one scoped account, installation-bound SecureStore key material, offline deck edits with durable request IDs and version review, complete catalog reads and timestamped confirmed plan essentials. Pending work is limited to deck edits. Connected screens hide live actions when disconnected. See docs/offline-library.md.
- npm run typecheck and npm test -- --test-concurrency=2 passed, 61 tests including parent suites. The catalog test used disposable PostgreSQL with 103 owned decks and 100 visible plans. A lost reply after a committed third-page edit did not duplicate the update, and a different draft survived until explicitly rebased. Other checks covered stale reads, cancellation, expiry, account switching, failed local saves and sign-out races. Expo exported a 5.3 MB Android Hermes bundle. SQLCipher flags appeared in both generated projects.
- Signed iPhone 17e simulator, iOS 27.2 Debug. A temporary local probe wrote a synthetic draft through the vault, relaunched the process, read it, denied a different owner and cleared it. Restored index.ts and reran Journey.testFourthSeat with the new storage build. Passed in 56.825 seconds including the saved-plan restart. This was a demo journey. No live email or remote account.
- Reviewed 20 engineering safeguards in docs/compliance-checklist.md. Privacy and terms screens, policy agreement, connected account erasure and provider lifecycle verification remain open. No publication or spending.
- Added an iOS prebuild plugin for SQLite backup exclusion. The first prebuild with --no-install required regenerating the CocoaPods workspace. Ran pod install and rebuilt, installed and launched successfully. A Foundation resource-value read on the simulator's Documents/SQLite directory returned isExcludedFromBackup true both before and after this change. This checks the flag only. Physical backup and restore remain untested.

## Connected venue discovery · V02, V04 and V11

- Added [venue compass, shared matching and list](docs/venue-atlas.md), preference editing, paginated catalog reads, optional private area refresh signals and bounded opt-in profile previews. Coordinates belong to reviewed venues and operator-supplied area centers. No personal map points, external tiles, service changes or spending.
- npm run typecheck passed. npm test -- --test-concurrency=2 passed 82 checks including parent suites. Local SQL fixtures covered 101 areas, 100 stores, 102 visible pods, approval and visibility filtering, private refresh topics, rollback, deduplication and short preview lifetimes. Projection tests covered 1,000 mixed and repeated locations, poles and the date line. Transport tests used mock callbacks. No mixed-device latency or physical performance measurement.
- Signed iOS 27.2 Debug, iPhone 17e simulator. Journey.testVenueAtlas passed in 23.381 seconds with the isolated fictional component fixture. Four tables across four stores in both views, a two-store cluster, one table in the one-hour window and a second preferred store after save. Inspected captures under docs/design/screenshots/atlas-*.png. Expo Android Hermes export passed at 5.4 MB. Android native runtime, provider directory, private delivery, chosen future times, connected map zoom and street-level context remain open.

## Reviewed plan sharing · V06

- Added a read-only confirmed-member projection, with eligibility, active public venue and schedule checks. Both table screens use the same [preview](docs/design/screenshots/share-preview.png). Display names are optional and start off. The player is asked to include only names agreed for sharing. The app does not collect separate participant consent receipts. See [one name selected](docs/design/screenshots/share-selected.png).
- The preview expires after at most 60 seconds. A second read checks membership, version, schedule, venue and all confirmed names before the native share sheet receives the reviewed text. Cancellation, offline state, timeout or changed data stop the handoff. No chat, roster identifiers, device location or share log. Public venue fields still depend on directory review.
- npm run typecheck and npm test -- --test-concurrency=2 passed, 100 checks including parent suites. Tests use local PostgreSQL, synthetic clocks and callback fixtures. Expo Android Hermes export succeeded at 5.4 MB.
- Signed iPhone 17e simulator, iOS 27.2 Debug. Journey.testSharePreview initially expected a Close button absent on this system sheet. Updated the test to detect the Copy action and tap the backdrop. Rerun passed in 39.527 seconds including held-seat exclusion, selection, reset, opening the system panel and cancellation. No recipient selected or external message sent. Android runtime and the complete connected-provider journey remain unverified.

## Partner handoff

Development paused at the owner's request after app commit 2d68df4. Refreshed eight screenshots with the signed iPhone 17e simulator. Journey.testFourthSeat passed in 25.265 seconds. The [README gallery](README.md#screenshots) and [partner prompt](HANDOFF.md) are ready for transfer. No app code changed during handoff.
