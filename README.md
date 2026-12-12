# Fourth Seat

An Android-first and iPhone project for finding four compatible adults to play together in person. Private, unpublished and in architecture review. No running app yet.

Start with the [product brief](PRODUCT.md), [decisions](docs/approvals.md), [blueprint](docs/blueprint.md), [delivery plan](prd.md) and [progress](activity.md).

## Reproduce the current checks

Use Node 24.22 or a compatible version. Run the following in a clean checkout.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run check:deps
npm test
```

The schema check runs against an isolated in-memory PostgreSQL engine. It requires no accounts, network database or player records. Native testing is a later gate. See [Android requirements](docs/android-setup.md) and [native verification](docs/verification-plan.md).
