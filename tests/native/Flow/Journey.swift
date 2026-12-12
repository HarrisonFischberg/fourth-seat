import XCTest

final class Journey: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "com.fourthseat.dev")
    func tap(_ id: String) {
        let control = app.descendants(matching: .any)[id].firstMatch
        XCTAssertTrue(control.waitForExistence(timeout: 30), "Missing \(id)")
        if !control.isHittable { app.swipeUp() }
        XCTAssertTrue(control.isEnabled, "\(id) should be enabled")
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = "before-" + id
        shot.lifetime = .keepAlways
        add(shot)
        control.tap()
    }
    func testLargeDiscovery() {
        continueAfterFailure = false
        app.launchArguments = ["-fixtureReset", "YES", "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"]
        app.launch()
        tap("adult")
        tap("enter-demo")
        tap("List")
        tap("Map")
        tap("view-table")
        XCTAssertTrue(app.descendants(matching: .any)["request-seat"].waitForExistence(timeout: 8))
    }
    func testFourthSeat() {
        continueAfterFailure = false
        app.launchArguments = ["-fixtureReset", "YES"]
        app.launch()
        tap("adult")
        tap("enter-demo")
        tap("view-table")
        tap("request-seat")
        tap("confirm-seat")
        XCTAssertTrue(app.staticTexts["Ready to play"].waitForExistence(timeout: 8))
        XCTAssertFalse(app.descendants(matching: .any)["save-problem"].exists)
        app.terminate()
        app.launchArguments = []
        app.launch()
        tap("My plans")
        tap("Open table")
        XCTAssertTrue(app.staticTexts["Ready to play"].waitForExistence(timeout: 8))
        tap("leave-seat")
        XCTAssertTrue(app.descendants(matching: .any)["request-seat"].waitForExistence(timeout: 8))
    }
}
