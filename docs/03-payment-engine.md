# Payment engine and routing

## Canonical transition rules

Every transition is an explicit command that checks the current state and row version. Invalid transitions return a domain conflict and create no ledger or outbox side effect. Terminal states are immutable except for a separately recorded discrepancy.
## State machines
Intent: CREATED -> PROCESSING -> SUCCEEDED | FAILED | REQUIRES_REVIEW. REQUIRES_REVIEW -> SUCCEEDED | FAILED only with authoritative evidence. Attempt: CREATED -> SUBMITTED -> SUCCEEDED | DECLINED | UNKNOWN. UNKNOWN -> SUCCEEDED | DECLINED after provider lookup or verified webhook. Terminal states do not regress. Conflicting terminal evidence opens a discrepancy. A declined attempt can permit a new attempt only when definitive no-charge evidence and policy allow it. Limit attempts to two for demo.
## Concurrency and idempotency
Unique (merchant_id, idempotency_key), canonical payload SHA-256, transactional insert with conflict handling. Lock intent row or compare version during transitions; partial unique index for active attempts. Provider key derived from attempt ID and reused for same operation. Simulator must enforce provider key uniqueness. No alternate provider on timeout, connection reset or ambiguous 5xx. Status query first; unresolved cases remain reviewable.

Same merchant and key plus the same canonical payload returns the original intent; the same key with a different hash returns `409 IDEMPOTENCY_KEY_REUSED`. Do not hash JSON by request key order. A provider key is stable for the lifetime of an attempt.
## Routing algorithm
Filter providers by supported currency/method, circuit state and capacity. Use rolling 5-minute metrics with minimum 30 observations; cold start uses configured weights. Score = 0.65*success_rate + 0.25*(1-min(p95_ms/2000,1)) + 0.10*cost_score. All inputs normalized 0..1; deterministic tie break by provider ID. Thresholds are proposed sandbox defaults, not industry standards. Log policy version and input snapshot. Open circuit on >=50% failures over 20+ samples; cooldown 30 seconds; bounded half-open probes; close after 3 successful probes. Keep separate business declines from infrastructure failures. Do not use agent text as routing code.

The local worker filters enabled providers by currency/method, applies the deterministic weighted selection with the documented unknown-attempt circuit threshold, selects by stable name tie-break, and persists a `RoutingDecision` with the policy version and metrics snapshot. More advanced p95/cost scoring remains optional hardening.
## Simulator scenarios
Healthy; slow; definitive decline; timeout before processing; timeout after successful capture; duplicate/out-of-order webhook; provider outage; incorrect settlement amount. Seed random generator for repeatable tests. Admin-only scenario controls. Provider names are illustrative, no actual integrations.
## Ledger
Use INR minor units, no floats. On confirmed simulated capture of 10000 paise: debit provider receivable 10000; credit merchant payable 10000. On simulated settlement: debit cash clearing and credit provider receivable. Fees and refunds deferred unless separate balanced journals and rules implemented. Never edit posted entries; reverse via new journal. This is a simplified operational ledger, not statutory accounting.

## Worker safety checklist

1. Claim an eligible intent with a lease and increment its version.
2. Create the attempt and provider idempotency key in a committed transaction.
3. Call the simulator outside the database transaction.
4. Map the result to definitive success/decline or `UNKNOWN`; never infer success from a transport error.
5. Resolve `UNKNOWN` with provider status inquiry before allowing a new attempt.
6. Post one journal only when authoritative success evidence exists.

The initial worker execution calls the local simulator outside the database transaction. A simulator success resolves the attempt and intent as successful; a definitive decline resolves them as failed; timeout, outage or transport failure resolves the attempt as `UNKNOWN` and the intent as `REQUIRES_REVIEW`. No alternate provider is selected from an ambiguous result.

`pnpm --filter @payflux/api worker:recover` performs a bounded status-inquiry pass for `UNKNOWN` attempts. A confirmed provider capture is resolved as successful using the same attempt/provider key; unresolved attempts remain reviewable and are not retried automatically.

