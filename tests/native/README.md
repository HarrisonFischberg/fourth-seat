# iPhone simulator · synthetic journey

Use a dedicated simulator with the development app installed under com.fourthseat.dev. Do not supply any service configuration for these tests. The fixtureReset argument clears the local demo profile and recurring dates. It never deletes a hosted account.

Build the app with npm run ios using the intended simulator. Keep Metro running locally. From this directory, run xcodegen generate, then substitute the chosen simulator UUID below.

```sh
xcodebuild -project FourthSeatChecks.xcodeproj -scheme FourthSeatChecks \
  -destination "platform=iOS Simulator,id=$UDID" -parallel-testing-enabled NO test
```

The test checks entry, selection, request, confirmation, readiness, restart, retrieval and release. XCTest attachments capture each action. Treat a button tap without the next state as a failure. Use simulator signing for Keychain. If a synchronized source directory adds Finder metadata to build artifacts, keep Xcode derived data under the normal local developer directory. CI=1 on the Metro process prevents Fast Refresh interrupting the run. Restart that process when changing imports.

Journey.testVenueAtlas launches the development-only iOS fixture with -atlasFixture YES. The fixture is unavailable when a live service is configured. It exercises the same VenueAtlas and DiscoveryFilters components used by connected discovery. Five public stores are fictional, including one outside the chosen radius. Check the cluster chooser, matching counts across map and list, a one-hour filter and selection of a second preferred store. The profile save in this fixture is in memory.

Journey.testSharePreview uses a fictional table only. Verify that a hold cannot share, confirm the seat, inspect the default message, select one display name and cancel. Reopen the preview to check that names are cleared. The simulator test detects the system sheet by its Copy action and dismisses it by tapping above the panel. It never taps Copy or selects a recipient. The dismissal gesture is specific to the iPhone 17e portrait layout.
