import { Injectable } from '@nestjs/common';
import { AttemptState, PaymentIntentState } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import { RoutingService } from '../routing/routing.service';

@Injectable()
export class PaymentWorker {
  constructor(private readonly prisma: PrismaService, private readonly ledger: LedgerService, private readonly routing: RoutingService) {}

  async claimNext(): Promise<{ attemptId: string; providerKey: string; amountMinor: string; currency: string } | null> {
    return this.prisma.$transaction(async (tx) => {
      const intent = await tx.paymentIntent.findFirst({
        where: { state: PaymentIntentState.CREATED },
        orderBy: { createdAt: 'asc' },
      });
      if (!intent) return null;

      const route = await this.routing.selectProvider(tx, intent);
      if (!route) return null;

      const updated = await tx.paymentIntent.updateMany({
        where: { id: intent.id, state: PaymentIntentState.CREATED, version: intent.version },
        data: { state: PaymentIntentState.PROCESSING, version: { increment: 1 } },
      });
      if (updated.count !== 1) return null;

      const attempt = await tx.paymentAttempt.create({
        data: {
          intentId: intent.id,
          providerId: route.provider.id,
          providerKey: `capture:${intent.id}:${randomUUID()}`,
          state: AttemptState.CREATED,
        },
      });

      await tx.routingDecision.create({
        data: {
          intentId: intent.id,
          attemptId: attempt.id,
          policyVersion: route.policyVersion,
          metricsSnapshot: route.metricsSnapshot,
          selectedProvider: route.provider.id,
        },
      });

      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: { state: AttemptState.SUBMITTED, version: { increment: 1 } },
      });

      await tx.outbox.create({
        data: {
          aggregateId: intent.id,
          eventType: 'ATTEMPT_SUBMITTED',
          payload: {
            event_id: attempt.id,
            type: 'attempt.submitted',
            aggregate_id: intent.id,
            attempt_id: attempt.id,
            provider_id: route.provider.id,
          },
        },
      });

      return {
        attemptId: attempt.id,
        providerKey: attempt.providerKey,
        amountMinor: intent.amountMinor.toString(),
        currency: intent.currency,
      };
    });
  }

  async executeNext() {
    const claimed = await this.claimNext();
    if (!claimed) return null;

    let outcome: 'SUCCEEDED' | 'DECLINED' | 'UNKNOWN' = 'UNKNOWN';
    let providerRef: string | undefined;
    try {
      const response = await fetch(`${process.env.SIMULATOR_URL ?? 'http://localhost:4100'}/v1/capture`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ provider_key: claimed.providerKey, amount_minor: claimed.amountMinor, currency: claimed.currency }),
        signal: AbortSignal.timeout(Number(process.env.SIMULATOR_TIMEOUT_MS ?? 3000)),
      });
      const data = await response.json() as { status?: string; provider_ref?: string };
      if (response.ok && data.status === 'SUCCEEDED') {
        outcome = 'SUCCEEDED';
        providerRef = data.provider_ref;
      } else if (response.status === 402 && data.status === 'DECLINED') {
        outcome = 'DECLINED';
      }
    } catch {
      outcome = 'UNKNOWN';
    }

    return this.resolveAttempt(claimed.attemptId, outcome, providerRef);
  }

  async recoverUnknown() {
    const attempts = await this.prisma.paymentAttempt.findMany({ where: { state: AttemptState.UNKNOWN }, orderBy: { createdAt: 'asc' }, take: 20 });
    const recovered = [];
    for (const attempt of attempts) {
      try {
        const response = await fetch(`${process.env.SIMULATOR_URL ?? 'http://localhost:4100'}/v1/status`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ provider_key: attempt.providerKey }),
          signal: AbortSignal.timeout(Number(process.env.SIMULATOR_TIMEOUT_MS ?? 3000)),
        });
        const data = await response.json() as { status?: string; provider_ref?: string };
        if (response.ok && data.status === 'SUCCEEDED') {
          const result = await this.resolveAttempt(attempt.id, 'SUCCEEDED', data.provider_ref);
          if (result) recovered.push(result);
        }
      } catch {
        // Leave the attempt UNKNOWN for the next recovery pass.
      }
    }
    return recovered;
  }

  private async resolveAttempt(attemptId: string, outcome: 'SUCCEEDED' | 'DECLINED' | 'UNKNOWN', providerRef?: string) {
    return this.prisma.$transaction(async (tx) => {
      const attempt = await tx.paymentAttempt.findUnique({ where: { id: attemptId } });
      if (!attempt) return null;
      const intentState = outcome === 'SUCCEEDED' ? PaymentIntentState.SUCCEEDED
        : outcome === 'DECLINED' ? PaymentIntentState.FAILED : PaymentIntentState.REQUIRES_REVIEW;
      const attemptState = outcome === 'SUCCEEDED' ? AttemptState.SUCCEEDED
        : outcome === 'DECLINED' ? AttemptState.DECLINED : AttemptState.UNKNOWN;
      await tx.paymentAttempt.update({ where: { id: attemptId }, data: { state: attemptState, providerRef, version: { increment: 1 } } });
      await tx.paymentIntent.update({ where: { id: attempt.intentId }, data: { state: intentState, version: { increment: 1 } } });
      if (outcome === 'SUCCEEDED') {
        const ledger = await this.ledger.postSuccessfulPayment(tx, attemptId, `payment-attempt:${attemptId}`);
        if (ledger?.posted) await tx.outbox.create({ data: { aggregateId: attempt.intentId, eventType: 'LEDGER_POSTED', payload: { event_id: ledger.journalId, type: 'ledger.posted', aggregate_id: attempt.intentId, attempt_id: attemptId, journal_id: ledger.journalId } } });
      }
      await tx.outbox.create({
        data: {
          aggregateId: attempt.intentId,
          eventType: outcome === 'SUCCEEDED' ? 'PAYMENT_SUCCEEDED' : outcome === 'DECLINED' ? 'PAYMENT_FAILED' : 'ATTEMPT_UNKNOWN',
          payload: { event_id: attemptId, type: outcome === 'SUCCEEDED' ? 'payment.succeeded' : outcome === 'DECLINED' ? 'payment.failed' : 'attempt.unknown', aggregate_id: attempt.intentId, attempt_id: attemptId },
        },
      });
      return { attemptId, outcome, intentId: attempt.intentId };
    });
  }
}
