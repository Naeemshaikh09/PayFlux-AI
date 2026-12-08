# 12-week solo roadmap
Assume 12–18 focused hours/week; reduce scope if placement arrives earlier. Each week ends with tests, docs and a working demo.
| Week | Deliverable | Exit gate |
|---|---|---|
| 1 | Repo, Compose, schema, auth | CI green; tenant test |
| 2 | Intent API and idempotency | 100 concurrent duplicate requests pass |
| 3 | Simulator, attempts, worker | timeout-after-capture safe |
| 4 | Ledger and webhooks | balanced and deduped journals |
| 5 | Routing, circuit breaker | outage scenario reproducible |
| 6 | Outbox, inbox, reconciliation | crash/replay and discrepancy tests |
| 7 | Dashboard, metrics, alerts | incident visible end-to-end |
| 8 | Agent tools and graph | evidence-linked read-only report |
| 9 | Proposals and approvals | stale/unauthorized changes blocked |
| 10 | Agent evaluation, security | 30 fixtures and threat tests |
| 11 | Load testing, optional Kafka | measured report; no integrity failures |
| 12 | Polish, demo video, interview prep | reproducible README and demo |
Critical path: intent -> attempts -> ledger -> routing -> observability -> agent -> approvals. If time limited, ship weeks 1–8 with read-only agent; defer Kafka and hosted deployment. Keep DSA preparation separate. Definition of done: code review checklist, automated tests, docs, error handling and reproducible demo. Track issues with P0 correctness, P1 demo functionality, P2 stretch labels.

## First development slice

Before Week 1 is complete, create the workspace, Compose for PostgreSQL and Redis, an API health endpoint, a migration, seed data, one CI workflow and a clean-checkout bootstrap. Do not start UI polish or agent prompting before this slice is reproducible.

## Priority rules

- P0: duplicate charge, ledger imbalance, tenant leakage, forged webhook, unsafe approval or lost durable event. Stop feature work until fixed.
- P1: broken demo workflow, missing observability, unusable error state or non-reproducible setup.
- P2: Kafka, advanced risk signals, visual polish and hosted deployment.

## Current implementation checkpoint

The deterministic Week 4 foundation is now present: provider webhooks use timestamped HMAC verification and event deduplication, and successful worker/webhook transitions create balanced provider-receivable to merchant-payable journals with a unique source event. Amount/currency validation and migration-time money/period constraints are present. A PostgreSQL-backed integration test covers uniqueness, positive-money constraints and deferred ledger balance enforcement; it runs in CI and requires a database service locally.

The deterministic agent foundation is also present: it persists merchant-scoped incidents, evidence and completed read-only runs from attempt metrics. The API now supports bounded, expiring routing proposals with separate admin approval, one-use execution, policy-version compare-and-swap and audit events. Remaining agent work is evidence-resolution/tool-by-tool authorization, fixture-based evaluation and optional model connectivity.

