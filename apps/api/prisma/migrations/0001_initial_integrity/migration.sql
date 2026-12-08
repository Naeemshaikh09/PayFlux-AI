-- Initial PayFlux schema. Generated from prisma/schema.prisma.
CREATE SCHEMA IF NOT EXISTS "public";

CREATE TYPE "MerchantStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "UserRole" AS ENUM ('MERCHANT', 'OPS', 'FINANCE', 'ADMIN', 'AGENT_SERVICE');
CREATE TYPE "PaymentIntentState" AS ENUM ('CREATED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'REQUIRES_REVIEW');
CREATE TYPE "AttemptState" AS ENUM ('CREATED', 'SUBMITTED', 'SUCCEEDED', 'DECLINED', 'UNKNOWN');
CREATE TYPE "LedgerSide" AS ENUM ('DEBIT', 'CREDIT');
CREATE TYPE "LedgerAccountType" AS ENUM ('PROVIDER_RECEIVABLE', 'MERCHANT_PAYABLE', 'CASH_CLEARING');
CREATE TYPE "OutboxEventType" AS ENUM ('PAYMENT_CREATED', 'ATTEMPT_SUBMITTED', 'ATTEMPT_UNKNOWN', 'PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'LEDGER_POSTED');

CREATE TABLE "merchants" ("id" UUID NOT NULL, "name" TEXT NOT NULL, "status" "MerchantStatus" NOT NULL DEFAULT 'ACTIVE', "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "merchants_pkey" PRIMARY KEY ("id"));
CREATE TABLE "api_keys" ("id" UUID NOT NULL, "merchant_id" UUID NOT NULL, "key_hash" TEXT NOT NULL, "label" TEXT NOT NULL, "revoked_at" TIMESTAMP(3), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id"));
CREATE TABLE "users" ("id" UUID NOT NULL, "merchant_id" UUID, "role" "UserRole" NOT NULL, "password_hash" TEXT NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "users_pkey" PRIMARY KEY ("id"));
CREATE TABLE "payment_intents" ("id" UUID NOT NULL, "merchant_id" UUID NOT NULL, "amount_minor" BIGINT NOT NULL, "currency" CHAR(3) NOT NULL, "method" TEXT NOT NULL, "state" "PaymentIntentState" NOT NULL DEFAULT 'CREATED', "version" INTEGER NOT NULL DEFAULT 1, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "payment_intents_pkey" PRIMARY KEY ("id"));
CREATE TABLE "idempotency_keys" ("id" UUID NOT NULL, "merchant_id" UUID NOT NULL, "key" TEXT NOT NULL, "payload_hash" TEXT NOT NULL, "intent_id" UUID NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id"));
CREATE TABLE "providers" ("id" UUID NOT NULL, "name" TEXT NOT NULL, "capabilities" JSONB NOT NULL, "enabled" BOOLEAN NOT NULL DEFAULT true, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "providers_pkey" PRIMARY KEY ("id"));
CREATE TABLE "incidents" ("id" UUID NOT NULL, "merchant_id" UUID NOT NULL, "provider_id" UUID NOT NULL, "severity" TEXT NOT NULL, "status" TEXT NOT NULL, "summary" TEXT NOT NULL, "evidence" JSONB NOT NULL, "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "resolved_at" TIMESTAMP(3), CONSTRAINT "incidents_pkey" PRIMARY KEY ("id"));
CREATE TABLE "agent_runs" ("id" UUID NOT NULL, "incident_id" UUID NOT NULL, "status" TEXT NOT NULL, "model" TEXT NOT NULL, "evidence" JSONB NOT NULL, "result" JSONB NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "agent_runs_pkey" PRIMARY KEY ("id"));
CREATE TABLE "payment_attempts" ("id" UUID NOT NULL, "intent_id" UUID NOT NULL, "provider_id" UUID NOT NULL, "provider_key" TEXT NOT NULL, "provider_ref" TEXT, "state" "AttemptState" NOT NULL DEFAULT 'CREATED', "version" INTEGER NOT NULL DEFAULT 1, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id"));
CREATE TABLE "routing_policies" ("id" UUID NOT NULL, "version" INTEGER NOT NULL, "weights" JSONB NOT NULL, "created_by" UUID NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "routing_policies_pkey" PRIMARY KEY ("id"));
CREATE TABLE "routing_decisions" ("id" UUID NOT NULL, "intent_id" UUID NOT NULL, "attempt_id" UUID NOT NULL, "policy_version" INTEGER NOT NULL, "metrics_snapshot" JSONB NOT NULL, "selected_provider" UUID NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "routing_decisions_pkey" PRIMARY KEY ("id"));
CREATE TABLE "webhook_events" ("id" UUID NOT NULL, "provider_id" UUID NOT NULL, "external_event_id" TEXT NOT NULL, "payload_hash" TEXT NOT NULL, "payload" JSONB NOT NULL, "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id"));
CREATE TABLE "ledger_accounts" ("id" UUID NOT NULL, "merchant_id" UUID NOT NULL, "type" "LedgerAccountType" NOT NULL, "currency" CHAR(3) NOT NULL, CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id"));
CREATE TABLE "journals" ("id" UUID NOT NULL, "source_event_id" TEXT NOT NULL, "currency" CHAR(3) NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "journals_pkey" PRIMARY KEY ("id"));
CREATE TABLE "ledger_entries" ("id" UUID NOT NULL, "journal_id" UUID NOT NULL, "account_id" UUID NOT NULL, "side" "LedgerSide" NOT NULL, "amount_minor" BIGINT NOT NULL, CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id"));
CREATE TABLE "outbox" ("id" UUID NOT NULL, "aggregate_id" UUID NOT NULL, "event_type" "OutboxEventType" NOT NULL, "payload" JSONB NOT NULL, "attempts" INTEGER NOT NULL DEFAULT 0, "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "lease_until" TIMESTAMP(3), "published_at" TIMESTAMP(3), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "outbox_pkey" PRIMARY KEY ("id"));
CREATE TABLE "inbox" ("consumer_name" TEXT NOT NULL, "event_id" UUID NOT NULL, "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "inbox_pkey" PRIMARY KEY ("consumer_name","event_id"));
CREATE TABLE "reconciliation_runs" ("id" UUID NOT NULL, "merchant_id" UUID NOT NULL, "provider_id" UUID NOT NULL, "period_start" TIMESTAMP(3) NOT NULL, "period_end" TIMESTAMP(3) NOT NULL, "export_hash" TEXT NOT NULL, "status" TEXT NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "reconciliation_runs_pkey" PRIMARY KEY ("id"));
CREATE TABLE "reconciliation_cases" ("id" UUID NOT NULL, "run_id" UUID NOT NULL, "intent_id" UUID, "type" TEXT NOT NULL, "status" TEXT NOT NULL, "evidence" JSONB NOT NULL, CONSTRAINT "reconciliation_cases_pkey" PRIMARY KEY ("id"));
CREATE TABLE "proposals" ("id" UUID NOT NULL, "merchant_id" UUID NOT NULL, "incident_id" UUID, "policy_version" INTEGER NOT NULL, "diff" JSONB NOT NULL, "evidence_hash" TEXT NOT NULL, "expires_at" TIMESTAMP(3) NOT NULL, "state" TEXT NOT NULL, "created_by" TEXT NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "proposals_pkey" PRIMARY KEY ("id"));
CREATE TABLE "approvals" ("id" UUID NOT NULL, "proposal_id" UUID NOT NULL, "approver_id" TEXT NOT NULL, "approved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "consumed_at" TIMESTAMP(3), CONSTRAINT "approvals_pkey" PRIMARY KEY ("id"));
CREATE TABLE "audit_events" ("id" UUID NOT NULL, "merchant_id" UUID NOT NULL, "actor_id" TEXT NOT NULL, "action" TEXT NOT NULL, "target_id" TEXT NOT NULL, "trace_id" TEXT NOT NULL, "details" JSONB NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id"));

CREATE UNIQUE INDEX "api_keys_key_hash_key" ON "api_keys"("key_hash");
CREATE INDEX "api_keys_merchant_id_revoked_at_idx" ON "api_keys"("merchant_id", "revoked_at");
CREATE INDEX "users_merchant_id_role_idx" ON "users"("merchant_id", "role");
CREATE INDEX "payment_intents_merchant_id_created_at_idx" ON "payment_intents"("merchant_id", "created_at");
CREATE UNIQUE INDEX "idempotency_keys_merchant_id_key_key" ON "idempotency_keys"("merchant_id", "key");
CREATE UNIQUE INDEX "providers_name_key" ON "providers"("name");
CREATE INDEX "incidents_merchant_id_provider_id_status_opened_at_idx" ON "incidents"("merchant_id", "provider_id", "status", "opened_at");
CREATE INDEX "agent_runs_incident_id_created_at_idx" ON "agent_runs"("incident_id", "created_at");
CREATE UNIQUE INDEX "payment_attempts_provider_key_key" ON "payment_attempts"("provider_key");
CREATE UNIQUE INDEX "payment_attempts_one_active_per_intent" ON "payment_attempts"("intent_id") WHERE "state" IN ('CREATED', 'SUBMITTED', 'UNKNOWN');
CREATE INDEX "payment_attempts_provider_id_created_at_idx" ON "payment_attempts"("provider_id", "created_at");
CREATE UNIQUE INDEX "routing_policies_version_key" ON "routing_policies"("version");
CREATE INDEX "routing_decisions_intent_id_created_at_idx" ON "routing_decisions"("intent_id", "created_at");
CREATE UNIQUE INDEX "webhook_events_provider_id_external_event_id_key" ON "webhook_events"("provider_id", "external_event_id");
CREATE UNIQUE INDEX "ledger_accounts_merchant_id_type_currency_key" ON "ledger_accounts"("merchant_id", "type", "currency");
CREATE UNIQUE INDEX "journals_source_event_id_key" ON "journals"("source_event_id");
CREATE INDEX "outbox_available_at_published_at_idx" ON "outbox"("available_at", "published_at");
CREATE UNIQUE INDEX "reconciliation_runs_merchant_id_provider_id_period_start_pe_key" ON "reconciliation_runs"("merchant_id", "provider_id", "period_start", "period_end", "export_hash");
CREATE INDEX "reconciliation_cases_run_id_status_idx" ON "reconciliation_cases"("run_id", "status");
CREATE INDEX "proposals_merchant_id_state_expires_at_idx" ON "proposals"("merchant_id", "state", "expires_at");
CREATE UNIQUE INDEX "approvals_proposal_id_key" ON "approvals"("proposal_id");
CREATE INDEX "audit_events_merchant_id_action_created_at_idx" ON "audit_events"("merchant_id", "action", "created_at");

-- Application validation is the first line of defense; these constraints protect the durable core.
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_amount_positive" CHECK ("amount_minor" > 0);
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_amount_positive" CHECK ("amount_minor" > 0);
ALTER TABLE "outbox" ADD CONSTRAINT "outbox_attempts_nonnegative" CHECK ("attempts" >= 0);
ALTER TABLE "reconciliation_runs" ADD CONSTRAINT "reconciliation_runs_period_valid" CHECK ("period_start" < "period_end");

CREATE OR REPLACE FUNCTION payflux_validate_journal_balance() RETURNS trigger AS $$
DECLARE
  debit_total BIGINT;
  credit_total BIGINT;
  entry_count INTEGER;
  invalid_currency_count INTEGER;
  target_journal UUID;
BEGIN
  target_journal := COALESCE(NEW."journal_id", OLD."journal_id");
  SELECT count(*),
         COALESCE(sum(CASE WHEN le."side" = 'DEBIT' THEN le."amount_minor" ELSE 0 END), 0),
         COALESCE(sum(CASE WHEN le."side" = 'CREDIT' THEN le."amount_minor" ELSE 0 END), 0),
         count(*) FILTER (WHERE la."currency" <> j."currency")
    INTO entry_count, debit_total, credit_total, invalid_currency_count
    FROM "journals" j
    LEFT JOIN "ledger_entries" le ON le."journal_id" = j."id"
    LEFT JOIN "ledger_accounts" la ON la."id" = le."account_id"
   WHERE j."id" = target_journal
   GROUP BY j."id";
  IF entry_count >= 2 AND (debit_total <> credit_total OR invalid_currency_count > 0) THEN
    RAISE EXCEPTION 'ledger journal % is not balanced or has mixed currencies', target_journal;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER ledger_entries_balanced
AFTER INSERT OR UPDATE OR DELETE ON "ledger_entries"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION payflux_validate_journal_balance();

ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "users" ADD CONSTRAINT "users_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_intent_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "payment_intents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_intent_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "payment_intents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "routing_decisions" ADD CONSTRAINT "routing_decisions_intent_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "payment_intents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "routing_decisions" ADD CONSTRAINT "routing_decisions_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "payment_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "routing_decisions" ADD CONSTRAINT "routing_decisions_selected_provider_fkey" FOREIGN KEY ("selected_provider") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webhook_events" ADD CONSTRAINT "webhook_events_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "journals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reconciliation_runs" ADD CONSTRAINT "reconciliation_runs_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reconciliation_runs" ADD CONSTRAINT "reconciliation_runs_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reconciliation_cases" ADD CONSTRAINT "reconciliation_cases_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "reconciliation_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reconciliation_cases" ADD CONSTRAINT "reconciliation_cases_intent_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "payment_intents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
