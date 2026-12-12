# iPhone simulator · synthetic journey

Use a dedicated simulator with the development app installed under com.fourthseat.dev. Do not supply any service configuration for these tests. The fixtureReset argument clears the local demo profile and recurring dates. It never deletes a hosted account.

Build the app with npm run ios using the intended simulator. Keep Metro running locally. From this directory, run xcodegen generate, then substitute the chosen simulator UUID below.

```sh
xcodebuild -project FourthSeatChecks.xcodeproj -scheme FourthSeatChecks \
  -destination "platform=iOS Simulator,id=$UDID" -parallel-testing-enabled NO test
```

The test checks entry, selection, request, confirmation, readiness, restart, retrieval and release. XCTest attachments capture each action. Treat a button tap without the next state as a failure. Use simulator signing for Keychain. If a synchronized source directory adds Finder metadata to build artifacts, keep Xcode derived data under the normal local developer directory. CI=1 on the Metro process prevents Fast Refresh interrupting the run. Restart that process when changing imports.
