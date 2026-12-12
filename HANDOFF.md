# Fourth Seat handoff

Start from the private repository’s main branch. The last app change was [2d68df4](https://github.com/HarrisonFischberg/fourth-seat/commit/2d68df4). The screenshot and handoff update changes no app code. The three codex/fourth-seat-ui-* branches archive earlier concepts. Do not merge them into main.

The previous Codex goal was paused for transfer. Open the project in a new Codex chat with **GPT 6.3 Astra, Medium** selected. Use the prompt below to establish a new persistent goal in that chat. Private GitHub access is required. No hosted service, paid account or external delivery is needed for the local demo.

## Copy into Codex

> Create and activate a persistent goal for this project. Use GPT 6.3 Astra with Medium reasoning throughout, including parallel agents. Continue Fourth Seat from the latest main branch of HarrisonFischberg/fourth-seat. Build a production-quality Android-first and iPhone app from one codebase that helps compatible local adult Magic players organize four-seat, in-person Commander games.
>
> Read AGENTS.md, README.md, docs/autonomous-development.md, docs/approvals.md, docs/intake-notes.md, docs/blueprint.md, prd.md, activity.md, docs/verification-plan.md and docs/launch-blockers.md. Inspect the working tree and current tests. Preserve the approved Lantern Atlas visual direction, original artwork, explicit 18+ gate, public venues, opt-in expiring visibility and privacy constraints. Do not restart intake or redesign from scratch.
>
> Verify the local build and baseline tests. Prioritize native Android verification if a licensed SDK is available. Otherwise proceed with the connected account and safety gaps, including privacy and terms review, explicit agreement, account export, reauthentication and deletion. Use synthetic data and local test doubles. Verify changes with automated and native journeys. Continue through all remaining roadmap work, including real-time convergence, map quality, offline recovery, accessibility and physical-device performance. Distinguish fixture evidence from live verification.
>
> Work autonomously through milestones using parallel agents with separate ownership, original or free licensed assets and reviewed private GitHub backups. Verify the repository remains private before pushing and confirm the remote commit afterward. Preserve other contributors’ changes. Track results, gaps, blockers and next steps in activity.md. Keep spending at $0 and the app unpublished. Respect approval gates. Do not accept licenses, create accounts, send external messages, enable hosted services or publish without explicit authorization. If one task is blocked, advance another. Continue until the full goal is verified or no authorized work remains. Do not stop between milestones to ask what comes next.

## Evidence at transfer

- TypeScript and 100 automated checks passed. The Android Hermes export was 5.4 MB. Android runtime testing on the original machine awaits [SDK license review](docs/android-setup.md).
- The iPhone 17e simulator ran the demo seat journey, large text, venue discovery and plan sharing with cancellation. See the [gallery](README.md#screenshots). Offline storage was checked with synthetic data.
- No real multi-phone provider session, production venue directory, production moderation, real account erasure or store publication was verified. Use the [safeguards](docs/compliance-checklist.md) to prioritize outstanding work.
- Local dependencies, generated native projects, simulator state, credentials and private machine tooling are excluded from the repository. Follow the [build instructions](README.md#local-build).
