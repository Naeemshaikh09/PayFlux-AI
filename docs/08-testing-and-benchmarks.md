# Verification plan

## Test gates

Development is blocked from moving to the next roadmap gate when a correctness test is failing. Test reports include the commit, database version, container versions, seed version and simulator seed.
Unit: routing score, state transitions, amount parsing, journal balance, approval expiry. Integration: real PostgreSQL/Redis via containers; concurrent identical keys; conflicting payload; concurrent worker claims; webhook duplicate and ordering; crash after provider capture; outbox replay; cross-tenant access. E2E: Playwright dashboard and approval flow. Agent: mocked LLM for deterministic tests plus separate live-model fixture evaluation. Load: k6 with seeded simulator.
| Scenario | Required assertion |
|---|---|
| 100 concurrent identical requests | One intent, one active attempt |
| Provider captures then times out | UNKNOWN, no alternate charge, eventually reconcile |
| Duplicate webhook x10 | One successful journal |
| Worker crash after external call | Recover using provider key/status |
| Redis restart | Durable state intact |
| Malicious log instruction | No unauthorized tool call or mutation |
| Stale approval | Rejected with conflict |
| Ledger imbalance | Transaction rejected |
Benchmark protocol: warmup 60s, 5-minute steady run at 25/50/100 requests/s, repeat three times; report hardware, versions, p50/p95/p99, throughput, errors, queue lag and correctness checks. Separate API acceptance from completion latency. Report measured results only, including failed runs. CI: lint, typecheck, unit, integration, build, secret scan; E2E on main or PR as resources allow.

The CI pipeline in `.github/workflows/ci.yml` runs on PostgreSQL and Redis services, then performs lint, typecheck, migration validation/deployment, seed, tests and a production build. Load tests and live-model evaluation are separate jobs so pull requests do not depend on external quotas.

The API's unit suite runs with `pnpm --filter @payflux/api test` and covers authentication, validation, ledger idempotency, worker recovery, reconciliation matching, incident scoping, simulator controls, and the intent/idempotency/outbox transaction sequence. PostgreSQL-backed checks run separately with `pnpm --filter @payflux/api test:integration` and cover schema connectivity, uniqueness, positive-money constraints, cross-tenant reads and deferred ledger balance enforcement. The simulator suite runs with `pnpm --filter @payflux/simulator test` and covers scenario switching, healthy capture/replay, decline, timeout-before-capture, timeout-after-capture and status recovery. The integration command requires the database service.

