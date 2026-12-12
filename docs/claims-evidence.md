# Claims and evidence

Every material claim (UI, landing page, store listing, metadata, email) needs
a row before launch.

| Claim | Where it appears | Evidence | Verified by | Status |
| --- | --- | --- | --- | --- |
| Local demo uses fictional venues and players | Demo welcome | src/data/demo.ts, docs/design/screenshots/before-adult.png | Code and simulator review | Demo only |
| A fourth confirmed seat makes this fixture ready | Demo table | tests/native/Flow/Journey.swift and docs/race-results.md | Simulator and local database checks | Multi-device verification open |
| Existing deck edits can be saved offline and retried | Connected deck editor | tests/library.test.mjs, tests/catalog-pages.test.mjs and docs/offline-library.md | Isolated database, mocked transport and native storage probe | Full connected journey open |
| Optional area visibility lasts up to two hours | Connected store selection | supabase/operations.sql and tests/db-operations.test.mjs | Local database checks | Cross-device expiry and offline withdrawal pending |
| Plan previews omit names until selected and recheck access before opening system sharing | Confirmed table | src/ui/PlanShare.tsx, tests/share-preview.test.mjs and tests/share-plan.test.mjs | Simulated callbacks, local SQL and iPhone simulator cancellation | Hosted and Android verification pending |
