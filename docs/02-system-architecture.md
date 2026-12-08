# System architecture

## Implementation shape

Use a pnpm workspace containing `apps/web`, `apps/api`, `apps/simulator` and `packages/*`, plus a uv-managed Python service under `services/agent`. The API and worker share domain modules but have separate process entrypoints. The simulator is an HTTP service with deterministic scenario controls. The agent communicates only through the API's scoped tool gateway.
## Decisions
Use Next.js + TypeScript + Tailwind for UI; NestJS for deterministic core; PostgreSQL + Prisma for durable state; Redis for ephemeral cache/rate limiting; Python FastAPI + LangGraph for agent. pnpm monorepo, Python uv, Docker Compose. Start as modular monolith plus agent and simulator processes. Add Kafka only after outbox correctness; avoid premature microservices. Pin compatible stable versions at implementation time.
```mermaid
flowchart TD
 UI[Next.js dashboard] --> API[NestJS API]
 API --> PG[(PostgreSQL)]
 API --> R[(Redis)]
 API --> W[Payment worker]
 W --> S[Provider simulators]
 S --> H[Webhook ingestion]
 H --> PG
 PG --> O[Outbox worker]
 O --> C[Consumers and reconciliation]
 UI --> A[Agent API]
 A --> T[Scoped tool gateway]
 T --> API
 API --> M[OpenTelemetry / Prometheus]
 W --> M
 A --> M
 M --> G[Grafana]
```
## Boundaries
Payment module owns intent/attempt transitions. Ledger module owns immutable postings. Routing module owns versioned policy. Reconciliation owns discrepancy cases. Agent never connects directly to the database or providers. Gateway validates identity, scope and arguments. PostgreSQL is authoritative; Redis loss must not compromise correctness.
## Request lifecycle
Authenticate merchant; validate integer minor units and currency; atomically insert intent/idempotency/outbox; return 202; worker claims intent, creates attempt and commits before external call; call simulator using stable provider idempotency key; record response or UNKNOWN; process signed webhook; atomically update state, ledger and outbox; publish at least once; consumer inbox deduplicates.

The API must not call a provider synchronously. A request is accepted only after the intent, idempotency record and initial event are committed. A worker may safely crash before attempt creation, after attempt creation, after the provider call or before webhook processing.

The worker command is `pnpm --filter @payflux/api worker:once`; it claims the oldest `CREATED` intent, selects the enabled provider with the deterministic name tie-break, creates a submitted attempt, executes the simulator with a stable provider key, records the response or `UNKNOWN`, and writes durable events. `pnpm --filter @payflux/api worker:recover` performs bounded status inquiry for ambiguous attempts instead of retrying an unknown capture.
## Reliability
Use bounded worker concurrency, exponential backoff with jitter for safe operations, timeouts, dead-letter review, per-provider bulkheads. Outbox worker claims rows with SKIP LOCKED and lease; crash after publish may duplicate event, hence consumer inbox. Never claim exactly-once delivery. Avoid holding DB locks across network calls. Lease expiry on submitted attempts triggers status inquiry rather than a new capture.
## Deployment
Compose services: web, api, worker, simulator, agent, postgres, redis, prometheus, grafana. Kafka optional profile. Local only by default; public demo requires TLS, auth, restricted endpoints and resource limits. Separate migration job and health/readiness probes. Backup/restore exercise before demo.

## Required service responsibilities

| Service | Owns | Must not own |
|---|---|---|
| API | validation, authentication, transactions and read models | provider network calls or agent decisions |
| Worker | attempt execution, status inquiry and outbox publishing | UI sessions or direct policy edits |
| Simulator | fake provider behavior and signed webhooks | production credentials or durable business state |
| Agent | investigation planning and typed recommendations | database access, retries, approvals or money movement |
| Dashboard | presentation and operator actions | business invariants |

