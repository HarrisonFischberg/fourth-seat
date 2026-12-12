# Launch blockers

| # | Blocker | Type (missing fact / failed check / legal review / approval) | Owner | Needed for | Status |
| --- | --- | --- | --- | --- | --- |

## Unknown business and legal inputs

Never infer these from a reference app. Never invent them.

- Legal entity and trading name: UNKNOWN
- Business location: UNKNOWN
- Launch countries/states: UNKNOWN
- Public business contact: UNKNOWN
- Privacy contact: UNKNOWN
- Minimum user age is 18. Enforcement and moderation review pending.
- Free and ad-free. No billing or trials.
- No paid orders or subscriptions.
- Sensitive location and account data. See data-inventory.md.
- Vendors, SDKs, analytics, AI providers, processors: UNKNOWN
- Retention or deletion exceptions: UNKNOWN

## Engineering and release dependencies

- Android tools require owner review of SDK terms. See [local setup](android-setup.md). The signed simulator demo passed its core journey. Android is untested.
- No hosted backend, live directory, production email, deployment or publication authorized.
- Confirm the pilot market, venue dataset rights, map credits, moderation capacity, adult eligibility policy, vendor retention and backup behavior. Review [brand constraints](brand-and-card-research.md) before distribution.
- Validate real multi-user sessions, foreground-only permissions, mixed-device roster convergence, deletion and recovery. Embedded database checks cannot replace these.

## Current gate status

The owner approved the blueprint and delegated design selection. Native iPhone simulator demo evidence is in activity.md. Android SDK license review, real-device accessibility and performance checks, connected provider tests, moderation staffing, background jobs, secure deletion, authorization of a live directory, regional rights, service disclosures and store review remain open. Do not ship the demo or infer legal approval.
