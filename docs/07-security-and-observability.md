# Security and observability

## Security acceptance gate

Before any public demo, run dependency and secret scans, rotate demo secrets, disable simulator controls for non-admin users, restrict CORS, enable TLS at the edge and verify that error responses contain no credentials, raw webhook payloads or stack traces. The default deployment remains local-only.
## Threat model
Duplicate charge -> DB constraints and provider keys; webhook forgery -> HMAC raw body, constant-time comparison, timestamp window and event dedupe; tenant leakage -> scoped queries and RBAC; prompt injection -> untrusted evidence, allowlisted tools, schema validation; stale approvals -> version and expiry checks; secret exposure -> environment secrets, redaction and secret scanning; denial of service -> bounded queues, limits and backpressure.
Roles: merchant, ops, finance, admin, agent-service. Agent service uses short-lived scoped credentials. Approval actor must be a human admin distinct from service proposer. No real payment credentials or personal financial data. Use Argon2id or bcrypt, TLS for hosted demo, secure cookies, CSRF protection, restricted CORS, dependency scanning. Never advertise PCI DSS certification.
## Metrics
Shipped metrics are low-cardinality counters for payment attempts by provider/outcome plus gauges for open incidents and pending outbox events. Webhook duplicate counts, agent-tool denials, latency histograms, queue age, reconciliation discrepancies, circuit state, OpenTelemetry spans and Grafana dashboards remain planned observability hardening. Avoid transaction IDs as metric labels. Trace IDs in structured logs; no secrets.

The API exposes an admin-only `GET /api/v1/metrics` endpoint in Prometheus text format. It currently publishes low-cardinality payment-attempt totals by provider/outcome, open incident count and pending outbox count. It deliberately omits merchant IDs, payment IDs, request IDs and raw payloads from labels; merchant-facing provider health is separately scoped to the authenticated merchant.
## Incident runbook
Alert -> inspect counts and time window -> compare provider error classes -> check queue/database -> isolate affected provider via deterministic circuit breaker -> agent investigation -> approval for policy changes -> verify recovery -> reconcile unknowns -> close incident with timeline and lessons. If model offline, continue manual workflow. If database unavailable, stop accepting new intents; do not assume failed payments.

Use structured JSON logs with `trace_id`, service, event name and outcome. Redact authorization headers, secrets, webhook signatures, raw payment payloads and personal data. Never use intent IDs, merchant IDs or request IDs as high-cardinality metric labels.

