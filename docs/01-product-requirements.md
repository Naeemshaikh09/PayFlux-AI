# Product requirements

## Delivery boundary

The first implementation is a local, single-node sandbox with seeded users and simulated providers. Multi-tenant behavior is still enforced in the data model and API so it can be tested before deployment. No requirement below authorizes real payment processing.
## Objective
Build a reproducible sandbox that demonstrates reliable payment orchestration and evidence-driven AI incident response. This is an independent portfolio project, not a Juspay integration or affiliated product.
## Users
Merchant developer creates payment intents; operations engineer investigates incidents; finance analyst reconciles ledger entries; administrator approves policy changes.
## Scope
MVP: simulated providers, intent/attempt state machines, idempotency, deterministic routing, balanced ledger, outbox, webhook ingestion, dashboard and read-only agent. V1: approval-gated routing changes, reconciliation, fault injection, load tests and incident replay. Stretch: Kafka, multi-worker deployment and advanced risk signals. No real funds, card numbers, UPI credentials, refunds to actual accounts or production compliance claims.
## Functional requirements
| ID | Requirement | Acceptance |
|---|---|---|
| FR01 | Create intent | Same merchant/key/payload returns same intent; changed payload returns 409 |
| FR02 | Execute payment | Concurrent requests cannot create two active attempts |
| FR03 | Route | Eligible healthy provider selected deterministically |
| FR04 | Resolve uncertainty | Timeout enters UNKNOWN; no blind retry |
| FR05 | Ledger | Each posting balances by currency; duplicate event creates no extra posting |
| FR06 | Webhooks | Signed events deduplicated; stale events cannot regress state |
| FR07 | Reconcile | Missing, duplicate and amount mismatch cases surfaced |
| FR08 | Agent | Evidence-linked diagnosis and typed recommendation |
| FR09 | Approval | Expiring, version-bound approval required for mutation |
| FR10 | Audit | Every tool call and policy change has trace and actor |
## Nonfunctional targets
Local benchmark target: 100 intent requests/s, p95 API latency under 250 ms excluding provider processing; zero duplicate simulated captures in concurrency suite; zero unbalanced journals. Targets are unmeasured until tests run. Record hardware, workload and errors. Availability is not claimed from a local demo.

## Explicit implementation decisions

- Amounts are positive integer minor units; the API transports them as decimal strings.
- Currency is `INR` in the MVP; unsupported currencies are rejected rather than converted.
- `POST /payments` creates work and returns `202`; completion is observed through `GET /payments/:id` and events.
- A timeout or ambiguous network failure never selects another provider until status inquiry or verified webhook evidence proves no charge.
- Every mutation is attributable to an authenticated actor and request/trace ID.

