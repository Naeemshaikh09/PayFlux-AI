# PayFlux AI

PayFlux AI is a local, simulated payment-orchestration sandbox for demonstrating reliable payment state management and evidence-driven incident response. It is an independent portfolio project and is not a Juspay integration or affiliated product.

**Status: deterministic sandbox implementation is ready for local development; external provider connections, hosted AI connectivity and real API keys remain intentionally deferred.** All providers and money movement are simulated.

## What will be built

- A TypeScript/NestJS payment API with idempotency, authentication and tenant isolation.
- The payment command atomically creates an intent, idempotency record and outbox event; the worker claims intents, executes the simulator, handles ambiguous outcomes and recovers through status inquiry.
- The API boundary now validates request fields, assigns request IDs and returns redacted structured errors.
- The web dashboard now checks API health and can submit a simulated payment intent from the browser.
- The dashboard retains the last idempotency key so the replay guarantee can be demonstrated interactively.
- The API has unit coverage for validation, authentication, agent tenant isolation, ledger idempotency, proposals and webhook verification, plus a PostgreSQL integration suite for schema invariants.
- A deterministic provider simulator supports healthy, slow, decline, outage, timeout-before and timeout-after-capture scenarios, including admin-controlled switching.
- A PostgreSQL-backed operational ledger, webhook inbox, reconciliation workflow and durable outbox are implemented.
- A Next.js dashboard covers transactions, simulator controls, provider health, incidents, reconciliation evidence and approval workflows.
- A Python/FastAPI agent that can investigate with allowlisted read tools and propose—but never directly execute—routing changes.

The implemented agent path is the deterministic read-only API service described in [Ai Agent Design](docs/04-ai-agent-design.md). Python/FastAPI model connectivity is optional future work and is not required for the local sandbox.

## Documentation index
- [Product Requirements](docs/01-product-requirements.md)
- [System Architecture](docs/02-system-architecture.md)
- [Payment Engine](docs/03-payment-engine.md)
- [Ai Agent Design](docs/04-ai-agent-design.md)
- [Database Schema](docs/05-database-schema.md)
- [Api And Events](docs/06-api-and-events.md)
- [Security And Observability](docs/07-security-and-observability.md)
- [Testing And Benchmarks](docs/08-testing-and-benchmarks.md)
- [Repository And Setup](docs/09-repository-and-setup.md)
- [Roadmap And Backlog](docs/10-roadmap-and-backlog.md)
- [Demo And Interview](docs/11-demo-and-interview.md)
- [Decisions Risks And References](docs/12-decisions-risks-and-references.md)

## Start here
Read [product requirements](docs/01-product-requirements.md), [system architecture](docs/02-system-architecture.md), [payment engine](docs/03-payment-engine.md) and [repository setup](docs/09-repository-and-setup.md) first. Then follow the implementation gates in the [roadmap](docs/10-roadmap-and-backlog.md).

## Non-goals and safety boundary

This project must not process real funds, real card data, real UPI credentials or production merchant traffic. It makes no PCI DSS, availability, accounting or provider-integration claim. Do not add a real payment provider without a separate security and compliance review.

## Documentation contract

The documents in this repository are the source of truth until code exists. If implementation intentionally changes a contract, update the relevant document, tests and decision record in the same change. Planned commands and ports are explicitly labeled until they are implemented.
