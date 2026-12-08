# PostgreSQL data model
Use UUID PKs, timestamptz UTC, bigint minor units, ISO currency, foreign keys and tenant-scoped indexes. Serialize bigint as decimal strings in JSON. Prisma migrations plus raw SQL for partial indexes and deferred ledger checks.

## Required conventions

All enum values are uppercase in storage. Every table containing merchant data carries `merchant_id` directly or derives it through a foreign key checked in the service query. Timestamps are UTC. JSONB fields are versioned when they cross a service boundary.
| Table | Key fields and constraints |
|---|---|
| merchants | id, name, status |
| users | id, merchant_id nullable for internal staff, role, password_hash |
| payment_intents | id, merchant_id, amount_minor >0, currency, method, state, version, created_at, updated_at |
| idempotency_keys | merchant_id, key, payload_hash, intent_id; composite unique |
| payment_attempts | id, intent_id, provider_id, provider_key unique, state, provider_ref, version, timestamps |
| providers | id, name, capabilities, enabled |
| routing_policies | id, version unique, weights JSONB, created_by |
| routing_decisions | intent_id, attempt_id, policy_version, metrics_snapshot, selected_provider |
| webhook_events | provider_id, external_event_id, payload_hash, received_at; composite unique |
| ledger_accounts | id, merchant_id, type, currency; unique merchant/type/currency |
| journals | id, source_event_id unique, currency, created_at |
| ledger_entries | id, journal_id, account_id, side DEBIT/CREDIT, amount_minor >0 |
| outbox | id, aggregate_id, event_type, payload, attempts, available_at, lease_until, published_at |
| inbox | consumer_name, event_id; composite PK |
| reconciliation_runs | id, provider_id, period_start/end, export_hash, status |
| reconciliation_cases | id, run_id, intent_id, type, status, evidence JSONB |
| incidents | id, provider_id, severity, status, opened_at, resolved_at |
| agent_runs | id, incident_id, actor_id, status, model, evidence JSONB, result JSONB |
| proposals | id, run_id, policy_version, diff JSONB, evidence_hash, expires_at, state |
| approvals | id, proposal_id unique, approver_id, approved_at, consumed_at |
| audit_events | id, actor_id, action, target_id, trace_id, redacted_details, created_at |
## Integrity
Partial unique index on payment_attempts(intent_id) where state in CREATED,SUBMITTED,UNKNOWN. All journal entries same currency as journal/account; deferred constraint trigger validates sum debits = sum credits and >=2 entries at commit; revoke UPDATE/DELETE for posted entries. Atomic state transition and journal/outbox insertion. Tenant checks on every query; integration tests for cross-tenant access. Index intents(merchant_id,created_at), attempts(provider_id,created_at), outbox(available_at) for unpublished rows. Retain idempotency records for entire sandbox transaction lifecycle.
## Reconciliation
Compare provider export keyed by provider reference and amount/currency to successful attempts and journal postings. Detect provider-only, internal-only, amount mismatch, duplicate references. Never auto-create financial postings from ambiguous exports. Open case, record evidence, resolve with authorized review. Repeat run is idempotent per provider/period/export hash (add unique key).

