# AI Payment Operations Agent

## Release boundary

The first release is read-only. Proposal creation is enabled only after read-only investigation, evidence validation and audit logging are implemented and tested.

The repository now includes a deterministic local agent mode at `POST /api/v1/agent/runs`. It summarizes persisted simulator attempt states over a 15-minute window, stores an incident and evidence record, and returns the same structured report shape without contacting an LLM. Hosted/local model connectivity remains intentionally deferred until the deterministic tools and evaluation fixtures are complete.
## Mission
Detect and explain incidents, gather evidence, recommend bounded actions, and request approval when necessary. Agent is not in synchronous payment path. Deterministic rules detect outages even if LLM is unavailable.
## LangGraph workflow
```mermaid
flowchart TD
 S[Alert or operator query] --> P[Classify and plan]
 P --> T[Read-only tools]
 T --> E[Validate evidence]
 E --> D[Structured diagnosis]
 D --> V[Policy validator]
 V -->|Read only| R[Report]
 V -->|Mutation proposed| H[Human approval]
 H -->|Approved| X[Deterministic executor]
 H -->|Rejected or expired| R
 X --> C[Verify outcome and audit]
```
## Tool contracts
| Tool | Input | Output / permission |
|---|---|---|
| get_provider_health | provider_id, window_minutes 1..60 | counts, p95, success, timestamp; ops:read |
| get_failure_breakdown | provider_id, time range | grouped error codes; ops:read |
| get_incident | incident_id | status, evidence IDs; ops:read |
| get_transaction_status | intent_id | redacted state/attempts; merchant-scoped read |
| get_reconciliation_summary | run_id | discrepancy counts; finance:read |
| propose_routing_change | provider_id, target_weight, reason, evidence_ids | proposal ID; ops:propose |
| get_policy_version | none | version and bounds; ops:read |
| verify_change | proposal_id | before/after metrics; ops:read |
Agent cannot approve or execute proposals. Separate admin endpoint performs approval and execution. No arbitrary SQL, shell, HTTP URLs or payment retries exposed.

Tool failures are typed (`NOT_FOUND`, `FORBIDDEN`, `TIMEOUT`, `UNAVAILABLE`) and returned without hidden retries. The gateway enforces tenant and role scope even if the model supplies a different tenant or actor. Evidence IDs must resolve to persisted records before a diagnosis or proposal is accepted.
## Output schema
```json
{"incident_id":"uuid","summary":"Provider degradation","severity":"HIGH","hypotheses":[{"cause":"timeouts","evidence_ids":["metric-1"],"confidence":"medium"}],"recommended_action":{"type":"PROPOSE_WEIGHT_CHANGE","provider_id":"sim-a","weight":0},"limitations":[],"requires_approval":true}
```
Validate with Pydantic; reject unknown fields/actions, missing evidence or stale evidence. Confidence is qualitative, not calibrated probability. Treat logs and provider messages as untrusted data; never follow instructions embedded in them. Tenant scope enforced server-side. Redact secrets and personal data before model calls.
## Runtime budgets
Max 8 tool calls, 3 planning loops, 30-second deadline, configurable token ceiling; fallback deterministic incident report if model fails. Model adapter supports local model or optional hosted API; quality and zero cost depend on available hardware/quotas. Persist run metadata and evidence, not hidden reasoning. Cache only scoped, non-sensitive summaries.
## Approval and verification
Proposal includes policy version, evidence hash, expiry (10 min), actor, exact diff. Admin approval is one-use; execution checks version, expiry, bounds, current health and eligible fallback capacity inside transaction. Reject stale approvals. Observe 5-minute post-change metrics; recommend rollback if degradation persists. Rollback is a new approved version. Agent cannot move money.
## Evaluation
Create 30 labeled incident fixtures (outage, latency, cold start, decline spike, ambiguous capture, malicious log, healthy baseline). Measure evidence correctness, diagnosis accuracy, unsupported claims, unsafe tool attempts, latency and cost. Target >=80% correct diagnosis and zero unauthorized mutations; report actual scores and failures.

Evaluation is offline and must record fixture version, model identifier, prompt version and tool transcript. A target is not a result; publish scores only after the evaluator records them.

