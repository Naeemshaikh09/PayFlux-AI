# Repository layout and setup

This layout is the implementation layout. The workspace, API, persistence migration, payment modules, web dashboard, simulator and local infrastructure now exist. PostgreSQL integration coverage is wired into CI; local execution of that suite requires a running database service. Keep a CI check that fails if a documented command is missing.
```text
payflux-ai/
  apps/web/                 # Next.js
  apps/api/src/modules/     # auth, payments, routing, ledger, webhooks,
                            # reconciliation, incidents, proposals, audit
  apps/api/src/worker/      # separate worker entrypoint
  apps/simulator/           # deterministic provider API
  services/agent/           # FastAPI, graph, tools, schemas, evals
  packages/contracts/       # shared JSON schemas and TS types
  packages/config/
  prisma/migrations/
  infra/compose.yaml
  infra/prometheus/
  infra/grafana/
  tests/integration/
  tests/e2e/
  tests/load/
  docs/
  .github/workflows/
  .env.example
  pnpm-workspace.yaml
  README.md
```
Bootstrap order: install Node and pnpm versions pinned by the repository, copy `.env.example` to `.env`, start PostgreSQL and Redis, generate the Prisma client, run the checked-in migration, seed the sandbox, then start services. Commands are `pnpm install`, `docker compose -f infra/compose.yaml up -d postgres redis`, `pnpm --filter @payflux/api db:generate`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`, and `pnpm test`. The deterministic agent currently runs inside the API; the separate Python service remains a later optional adapter. Env keys: `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET`, `SIM_WEBHOOK_SECRET`, `AGENT_SERVICE_TOKEN`, `LLM_BASE_URL`, `LLM_MODEL`, optional `LLM_API_KEY`. Use local placeholders only in `.env.example`. Suggested ports: web 3000, API 4000, simulator 4100, agent 8000, Grafana 3001.

The seed command creates one merchant, merchant user, operations user, finance user, admin user, two providers and a baseline routing policy. It must be safe to rerun in a disposable local database and never contain real credentials.

