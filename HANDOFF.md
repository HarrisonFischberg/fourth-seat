# Fourth Seat handoff

Start on `main` and follow the [local build guide](README.md#local-build). The demo uses fictional data and needs no hosted service. The earlier `codex/fourth-seat-ui-*` branches are archived design concepts.

## Next steps

Verify the Android runtime after SDK review. Use synthetic data to test account export, reauthentication and deletion. Keep the adult-only gate, public venues and expiring opt-in visibility intact. See the [delivery plan](prd.md) and [launch blockers](docs/launch-blockers.md).

## Previous verification

- TypeScript and 100 automated checks passed. The Android Hermes export was 5.4 MB. Android runtime testing on the original machine awaits [SDK license review](docs/android-setup.md).
- The iPhone 17e simulator ran the demo seat journey, large text, venue discovery and plan sharing with cancellation. See the [gallery](README.md#screenshots). Offline storage was checked with synthetic data.
- No real multi-phone provider session, production venue directory, production moderation, real account erasure or store publication was verified. Use the [safeguards](docs/compliance-checklist.md) to prioritize outstanding work.
- Local dependencies, generated native projects, simulator state, credentials and private machine tooling are excluded from the repository. Follow the [build instructions](README.md#local-build).
