# Decisions, risks and references

This file records the constraints that protect the project from becoming a generic payment mock or an unsafe AI demo. New deviations should add an ADR with context, decision, alternatives, consequences and migration impact.
## Architecture decision records
ADR-001 PostgreSQL as source of truth: relational constraints and transactional ledger; tradeoff schema migrations. ADR-002 modular monolith first: manageable solo development; tradeoff shared deployment. ADR-003 AI advisory by default: protects financial invariants; tradeoff human latency. ADR-004 simulated providers: reproducibility and no real funds; tradeoff no production integration evidence. ADR-005 outbox before Kafka: correctness first; tradeoff polling latency. ADR-006 Python agent alongside TypeScript core: mature graph tooling; tradeoff two runtimes.
## Risk register
| ID / risk | Likelihood / impact | Mitigation | Trigger |
|---|---|---|---|
| R1 Scope creep | High / High | MVP gate; Kafka optional | New feature before correctness gates |
| R2 Model cost or weak local hardware | Medium / Medium | Mock adapter and deterministic fallback | Agent runs exceed budget or timeout |
| R3 Duplicate captures | Medium / Critical | Stable keys, `UNKNOWN` state and concurrency tests | Ambiguous provider response |
| R4 AI hallucination or prompt injection | High / High | Evidence IDs, typed output, allowlisted tools and approval | Untrusted evidence affects an action |
| R5 Misleading metrics | Medium / High | Seed labels and benchmark methodology | Demo shows unmeasured numbers |
| R6 Schedule changes | Medium / Medium | Ship read-only MVP early | Less than 12 weeks remain |
| R7 Public hosting exposure | Medium / High | Local Compose demo and recording | Request for public URL |
## Implementation references
Official documentation starting points: https://docs.nestjs.com/ ; https://nextjs.org/docs ; https://www.postgresql.org/docs/ ; https://www.prisma.io/docs/ ; https://redis.io/docs/ ; https://kafka.apache.org/documentation/ ; https://docs.langchain.com/ ; https://opentelemetry.io/docs/ ; https://prometheus.io/docs/ ; https://grafana.com/docs/ ; https://grafana.com/docs/k6/ ; https://owasp.org/www-project-api-security/ . Pin versions only after checking compatibility and licenses. No proprietary Juspay architecture is assumed.

