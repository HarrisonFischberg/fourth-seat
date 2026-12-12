# Discovery data inventory

No application data has been collected. These are proposed limits for review, pending implementation and verification, including log, backup and deletion behavior. Only synthetic data is authorized for testing.

| Data | Purpose and collection | Access and storage | Proposed lifetime and deletion |
| --- | --- | --- | --- |
| Device position | Optional nearby search while using the app | Device memory only. Compute distances locally where possible. | Discard immediately after deriving the area or distance. No coordinate history, analytics, logs or backup. |
| Chosen broad area, opt-in time and expiry | Temporary discoverability from a separate off-by-default control | One current record per player. No personal coordinates or precise distances to other players. | Stop visibility and invalidate caches at opt-out, sign-out or two hours, whichever comes first. Remove the active record, no history. Verify expiry during disconnect and server downtime. |
| Account, display name, adult attestation and policy version | Authenticate and restrict participation | Identity service and restricted account record. No public email, birth date or ID photos. | Until account deletion. Revoke sessions immediately and clear local account data at sign-out. Verify provider timelines. |
| Experience, play style, travel preferences, preferred venues | Find compatible public games | Account defaults and limited game-specific profile. Keep travel preferences private. | Until updated or deleted. Remove per-game snapshots with the game. |
| Deck nickname, bracket and edit version | Select a deck and sync offline changes | Owner storage and isolated local cache. Reveal selected bracket to prospective participants. | Until removed by owner. Clear cache at sign-out. Do not restore deleted decks on stale sync. |
| Public venue, game time, roster, RSVP and attendance | Coordinate a game or recurring series | Members and permitted previews. Cache only confirmed plan essentials offline. | Remove offline plans when canceled or after scheduled end. Purge occurrence data after seven days. Retain recurring settings until canceled. No player movement history. |
| Coordination messages | Chat within the pod | Restricted to current participants. No public preview or third-party chat analytics. | Purge seven days after game end or cancellation. Separately handle reported excerpts. |
| Blocks and hidden items | Honor safety choices | Owner and access-control checks only | Until reversed or account deletion. Clear stale discovery entries when access changes. |
| Reports and limited evidence | Resolve abuse | Restricted moderation access. No reporter details disclosed to reported members. | Proposed 30 days after closure, subject to review of safety needs and required exceptions. |
| Shared plan | User selects a public venue, time and visible participant names to share | Native share preview and selected external destination | No app-side share log. Explain that external copies cannot be recalled. |

## Unresolved review

Verify operational logs, backup lifetimes, provider deletion, offline cache isolation, account deletion exceptions and launch jurisdictions before handling real data. Do not send a user's exact location to a map provider. Assess viewport and search query leakage separately. No analytics, advertising, payment processing, public email delivery or push provider has been approved. See [vendor research](vendor-research.md).
