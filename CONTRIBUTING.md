# Contributing

Use macOS, Node.js 24 and Apple Command Line Tools. Use full Xcode for simulator builds and a physical iPhone for camera checks. The interface and user-facing errors are in Serbian Latin script.

1. Create a focused branch and describe the affected F01–F19 requirement.
2. Keep server validation authoritative. Changes to API shapes must update the Swift models, web client and [API contract](implementacija-ios/dokumentacija/ios-sqlite/ugovor.md) together.
3. Use temporary databases for tests. Do not commit a live database, session tokens, signing material or personal photographs.
4. Run the relevant [checks](docs/TESTING.md). Include the command and outcome in the pull request, distinguishing executed tests from code inspection.
5. Update documentation when a workflow, prerequisite or behavior changes. Preserve the third-party asset credits.

The runtime service has no npm dependencies. Playwright is optional and is used only by browser validation scripts. Tests create disposable SQLite databases and fictional accounts. Avoid editing historical validation claims to imply that an unexecuted test passed.

Areas of the project:

- `implementacija-ios/servis/`: authentication, permissions, transactions, state transitions and billing.
- `implementacija-ios/ios/`: SwiftUI screens, URLSession client, models and Keychain storage.
- `implementacija-ios/admin/`: administrator forms, calendars and evidence review.
- `implementacija-ios/provere/`: executable integration and regression scenarios.

The project is currently distributed without an open-source license for its original code; publication alone does not add one.
