# Compliance checklist — 20 safeguards

Statuses: PASS / FAIL / BLOCKED / NEEDS REVIEW / NOT APPLICABLE.
PASS = engineering checks passed, not legal approval. NOT APPLICABLE needs a
documented reason from actual app behavior. Missing tools or credentials are
BLOCKED, never PASS.

Item text: `~/.codex/skills/new-app/references/safeguards.md`.

| # | Safeguard | Status | Applicability / rationale | Remediation | Files / routes | Tests or checks | Evidence | Owner / open items |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Privacy policy | FAIL | Connected email, account and area data | Write and review notice, link before email entry | src/live/Connected.tsx | Reviewed Welcome and Profile | docs/data-inventory.md | Owner contact and jurisdictions |
| 2 | Terms of service | FAIL | Adult public meetups require conduct expectations | Draft and review terms before collecting acceptance | src/live/Connected.tsx | Profile sends policy version without terms screen | Profile save handler | Owner terms review |
| 3 | Refund policy | NOT APPLICABLE | Free app has no purchases or paid orders | Recheck if scope changes | package.json | Reviewed app dependencies and scope | docs/intake-notes.md | No commerce planned |
| 4 | Cookie policy | NEEDS REVIEW | Native client stores a session locally | Check provider and release network behavior | src/live/client.ts | Reviewed storage adapter | docs/offline-library.md | Provider integration pending |
| 5 | Cookie consent banner | NEEDS REVIEW | No embedded browser in the current account flow | Check service behavior and applicable consent decisions | src/live/Connected.tsx | Reviewed code entry | src/live/client.ts | Market and provider pending |
| 6 | Form consents | FAIL | Age and visibility are explicit, policy acceptance is missing | Present documents and record actual agreement | src/live/Connected.tsx | Reviewed profile submission | policy v1 supplied by client | Product and owner |
| 7 | No unnecessary data | NEEDS REVIEW | Library keeps dated essentials, excludes chat and presence | Verify on devices and review provider retention | src/domain/offline.ts | Projection and expiry assertions | tests/offline.test.mjs | Device backup and log review |
| 8 | Third-party SDK audit | NEEDS REVIEW | SQLCipher, SecureStore, NetInfo and Supabase used | Review transitive SDKs and platform declarations | package-lock.json | Checked direct dependencies | app.json | Release build audit |
| 9 | No dark patterns | NEEDS REVIEW | Visibility starts off, seat hold is time-limited | Check withdrawal, cancellation and errors on both phones | src/live/Connected.tsx and LiveTable.tsx | Inspected visibility and departure actions | docs/verification-plan.md V04 | Multi-device run |
| 10 | No hidden fees | NOT APPLICABLE | No fees, subscription or checkout | Recheck before release | package.json | Reviewed scope and controls | docs/intake-notes.md | Free and ad-free |
| 11 | No fake reviews | NOT APPLICABLE | No review, rating or testimonial feature | Keep fixtures labeled in previews | App.tsx | Reviewed demo entry | docs/design/screenshots/before-adult.png | Review store copy separately |
| 12 | No unsupported claims | NEEDS REVIEW | Compatibility and availability depend on current data | Verify all release statements | src/live/Connected.tsx | Compared fixture labels and provider state | docs/claims-evidence.md | No store listing |
| 13 | Alt text | NEEDS REVIEW | Illustration has a description and map has a list | Check every actionable icon with screen readers | src/ui/Enchantment.tsx and Discover.tsx | Reviewed accessibility label and list action | tests/native/Flow/Journey.swift | VoiceOver and TalkBack |
| 14 | Color contrast (WCAG 2.2 AA) | NEEDS REVIEW | Solid text combinations tested | Measure remaining states, maps and overlays | src/ui/palette.ts | 20 pairs, lowest 7.01 to 1 | tests/palette.test.mjs | Device checks pending |
| 15 | Keyboard navigation | BLOCKED | Native text entry and assistive focus | Run external keyboard journeys | src/ui/kit.tsx | Touch automation only | tests/native/Flow/Journey.swift | Physical devices pending |
| 16 | Business details | BLOCKED | No verified operator or contact | Supply and review contact details | docs/launch-blockers.md | Checked decision record | docs/approvals.md | Owner |
| 17 | Children's data | NEEDS REVIEW | 18+ self-attestation and adult profile requirement | Review enforcement and underage reports | src/live/Connected.tsx and supabase/catalog.sql | Fixture eligibility checks | tests/catalog.test.mjs | Policy and moderation pending |
| 18 | Email unsubscribe | NOT APPLICABLE | Only user-requested sign-in codes, no marketing subscriptions | Reassess if communications change | src/live/client.ts | Reviewed startEmail function | docs/intake-notes.md | No real emails sent |
| 19 | Asset and code licenses | NEEDS REVIEW | Original art, generated illustration, dependencies and native libraries | Review rights and collect license notices | assets and package-lock.json | Checked provenance notes | docs/asset-licenses.md | SQLCipher and dependency notices pending |
| 20 | Data deletion request | FAIL | Demo deletion and SQL operations exist, connected request path incomplete | Implement reauthentication, erasure and provider cleanup verification | App.tsx and supabase/account.sql | Local account tests only | tests/account.test.mjs | Provider jobs and second-device checks |
