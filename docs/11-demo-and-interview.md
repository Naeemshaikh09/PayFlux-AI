# Portfolio and interview strategy

Only present capabilities that are implemented and backed by a recorded test or measured run. Until then, label the project “design finalized; implementation pending.”
## Five-minute demo
0:00 explain payment uncertainty and architecture. 0:45 create payment and repeat same key; show one intent. 1:30 inject provider outage and show circuit/routing. 2:15 inject timeout after capture; demonstrate no blind retry and reconciliation. 3:00 agent gathers metrics and explains incident with evidence. 4:00 approve a bounded routing proposal, verify policy version and audit. 4:45 show tests and actual benchmark results.
## Demo controls

The demo uses a seeded database and a known simulator seed. Reset the environment before recording, display a visible `SIMULATED` badge, and keep a fallback recording if local model availability is unreliable. The dashboard polls non-terminal payment intents and stops when a terminal state is observed. Replay the same idempotency key to demonstrate that no second intent is created.

## UI pages
Overview: throughput, success rate, p95, queue age; transactions: filters, state timeline and attempts; providers: health, circuit, policy version; incidents: evidence and agent run; reconciliation: discrepancies; approvals: exact diff, expiry, approve/execute; sandbox: fault controls. Use clear loading/empty/error states, accessible charts and explicit SIMULATED badge. Never show fake production metrics.
## Interview questions
Why PostgreSQL over MongoDB? Explain constraints, atomic journal posting and transactions. Why not retry timeouts? Capture may already have succeeded. Exactly once? At-least-once transport plus idempotent consumers and durable invariants. Why AI outside hot path? Latency, determinism and safety. Why Kafka optional? Outbox is sufficient for early scale; broker adds operational complexity. How handle concurrent approvals? Version compare-and-swap and one-use approval transaction. How evaluate AI? Labeled fixtures, evidence checks and unsafe-action rate.
## Resume bullets (use only after implementation)
- Built a simulated payment orchestration engine with idempotent APIs, safe failover and double-entry ledger.
- Developed an evidence-driven AI operations agent with scoped tools and approval-gated routing proposals.
- Validated reliability using concurrency, fault-injection and load tests; insert measured metrics only after verification.
No hiring guarantee or claim of Juspay endorsement. Prepare DSA, OS, DBMS, networking and system design independently.

