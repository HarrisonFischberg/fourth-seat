# Final seat contention · 12 December 2026

**100 of 100 overlapping two-player claims passed** on PostgreSQL 17.12, macOS arm64 and Node 24.22.0. Synthetic participant 4 won 41 times, participant 5 won 59 times. The 100 rounds took 1,764 ms excluding startup and teardown. This elapsed time covers a local test harness and does not establish a device latency or fairness guarantee.

## What was exercised

The [opt-in runner](../tests/race/claims.mjs) applies [the schema](../replica/schema.sql) and [RPC definitions](../supabase/operations.sql) directly in a new database. Two independent PostgreSQL backend processes assume the authenticated role, each with a different synthetic subject and owned deck. Each round creates a fresh pod with three confirmed seats and alternates the order in which clients submit requests.

A third connection locks that pod for the starting barrier. It queries PostgreSQL's blocking PID lists and releases the lock only after **both** contenders are waiting concurrently. The clients then compete to claim seat 4 from version 1. Each round asserts the following outcomes.

- Exactly one request succeeds and the losing client receives a stale-version error.
- A replay of the winner's original request returns the same held roster and version. The other client cannot see the hold deadline. Its fresh retry sees a full table.
- The held seat leaves the table unready. Confirmation produces four distinct confirmed people in both clients' reads and in the underlying ordered database rows. Nobody displaces the three original members.
- The winner leaves and the second client sees the final seat reopen with all three earlier commitments intact.

The server accepted only a private Unix socket inside a newly created temporary directory. TCP listening was disabled and verified. The process exited with code 0 and the cluster directory was removed. No global installs, account setup, hosted services or app dependency changes were needed.

## Reproduce from the repository root on Apple silicon

The first two commands prepare isolated dependencies in the Git-ignored .local/race directory. The test itself needs no internet access. It is separate from npm test.

```sh
mkdir -p .local/race
npm install --prefix .local/race --ignore-scripts --no-fund --no-audit --save-exact @embedded-postgres/darwin-arm64@17.12.0-beta.19 pg@8.23.1
node tests/race/claims.mjs
```

The tested Apple silicon binary distribution had an empty symlink manifest. Other platforms and distributions have not been checked. The checkout path must be short enough for the operating system's Unix socket path limit.

| Input | SHA-256 |
| --- | --- |
| replica/schema.sql | ca5e7695d092514a975e69c462b884e9312bfe76e5dbc175288ef9859ae93808 |
| supabase/operations.sql | f23df0d12f041740d0f3dcc3565a6ab4ba148002995a0427d191f407550b23ab |

## Remaining evidence

The fixture replaces the authentication provider with a test-only subject function. The result covers database contention in V03, with sequential confirmation and cancellation after the race. It does not verify hosted authentication, simultaneous confirmation of multiple held seats, transport retries over a real network, private realtime delivery or Android and iPhone screen convergence. Those checks remain open.
