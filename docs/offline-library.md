# Offline library

The connected app stores a single account’s saved decks, pending edits and confirmed plans in SQLCipher. An installation-bound key lives in SecureStore. Use a fresh native build after changing the SQLite plugin. The vault checks cipher status before creating its table. The demo uses separate keys and synthetic data.

## What a player can do

- After signing in with an eligible profile, open **My plans** or **Decks**. On a cold start offline, confirm adulthood and use **Resume saved session**. This requires a previously saved library and an unexpired local session for that account and service. Reconnect to renew an expired session.
- View dated confirmed plan details for the next 60 days. Only the game ID, public venue name and address, start and end are saved. New invitations, readiness, rosters, player positions and chat stay out of the library. Cancellations become visible after a successful refresh. Ended plans are removed when open or on next access.
- Edit the nickname or bracket of an existing deck offline. The app saves the draft and its request ID before attempting upload. It loads every page on reconnect and compares versions. Equal fields count as a completed update. Conflicting fields require the player to choose a version. Choosing the draft rechecks the reviewed version at the server. A deleted deck stays deleted.
- New decks, seats, chat, visibility and RSVPs require connectivity. A pending deck cannot be used for a live request. Signing out asks before discarding pending edits and clears the local library. If the server cannot confirm sign-out, visibility can persist until expiry.

## Verification and remaining work

Run npm run typecheck and npm test. The library tests simulate storage failures, account changes, late responses, restart and cancellation. The pagination suite exercises the SQL in disposable PostgreSQL. The native storage check used a temporary development entry on an isolated iPhone 17e simulator with fictional data. It saved a draft through the real vault, terminated the process, relaunched, compared the draft, checked a different owner returned no snapshot, cleared the vault and verified the first account returned no snapshot. The normal entry was restored afterward.

Still needed before release are a two-device provider test, physical iOS backup exclusion verification, interrupted uninstall and restore testing, Android runtime coverage and device-level testing of the connected screens. A cold start with an expired session requires a connection. Keep real data out of development.
