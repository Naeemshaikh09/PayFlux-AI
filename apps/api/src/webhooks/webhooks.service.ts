import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { AttemptState, PaymentIntentState } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { LedgerService } from '../ledger/ledger.service';

type ProviderEvent = {
  event_id: string;
  provider_key: string;
  status: 'SUCCEEDED' | 'DECLINED';
  provider_ref?: string;
  amount_minor: string;
  currency: string;
};

@Injectable()
export class WebhooksService {
  constructor(private readonly prisma: PrismaService, private readonly ledger: LedgerService) {}

  async ingest(providerName: string, rawBody: Buffer, timestamp: string, signature: string) {
    this.verifySignature(rawBody, timestamp, signature);
    let event: ProviderEvent;
    try { event = JSON.parse(rawBody.toString('utf8')) as ProviderEvent; } catch { throw new BadRequestException('Invalid webhook JSON'); }
    if (!event.event_id || !event.provider_key || !event.amount_minor || !event.currency || !['SUCCEEDED', 'DECLINED'].includes(event.status)) throw new BadRequestException('Incomplete webhook event');
    if (!/^\d+$/.test(event.amount_minor) || BigInt(event.amount_minor) <= 0n) throw new BadRequestException('Invalid webhook amount');

    const provider = await this.prisma.provider.findUnique({ where: { name: providerName } });
    if (!provider) throw new BadRequestException('Unknown provider');
    const payloadHash = createHmac('sha256', process.env.SIM_WEBHOOK_SECRET ?? 'local-webhook-secret').update(rawBody).digest('hex');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const duplicate = await tx.webhookEvent.findUnique({ where: { providerId_externalEventId: { providerId: provider.id, externalEventId: event.event_id } } });
        if (duplicate) return { duplicate: true, status: 'accepted' };
        await tx.webhookEvent.create({ data: { providerId: provider.id, externalEventId: event.event_id, payloadHash, payload: event } });

        const attempt = await tx.paymentAttempt.findUnique({ where: { providerKey: event.provider_key }, include: { intent: true } });
        if (!attempt) throw new ConflictException({ code: 'ATTEMPT_NOT_FOUND' });
        if (attempt.state === AttemptState.SUCCEEDED || attempt.state === AttemptState.DECLINED) return { duplicate: false, status: 'stale_ignored' };
        if (attempt.intent.amountMinor.toString() !== event.amount_minor || attempt.intent.currency !== event.currency) throw new ConflictException({ code: 'WEBHOOK_AMOUNT_MISMATCH' });

        const succeeded = event.status === 'SUCCEEDED';
        await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { state: succeeded ? AttemptState.SUCCEEDED : AttemptState.DECLINED, providerRef: event.provider_ref, version: { increment: 1 } } });
        await tx.paymentIntent.update({ where: { id: attempt.intentId }, data: { state: succeeded ? PaymentIntentState.SUCCEEDED : PaymentIntentState.FAILED, version: { increment: 1 } } });
        if (succeeded) {
          const ledger = await this.ledger.postSuccessfulPayment(tx, attempt.id, `payment-attempt:${attempt.id}`);
          if (ledger?.posted) await tx.outbox.create({ data: { aggregateId: attempt.intentId, eventType: 'LEDGER_POSTED', payload: { event_id: ledger.journalId, type: 'ledger.posted', aggregate_id: attempt.intentId, attempt_id: attempt.id, journal_id: ledger.journalId } } });
        }
        await tx.outbox.create({ data: { aggregateId: attempt.intentId, eventType: succeeded ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED', payload: { event_id: event.event_id, type: succeeded ? 'payment.succeeded' : 'payment.failed', aggregate_id: attempt.intentId, attempt_id: attempt.id } } });
        return { duplicate: false, status: succeeded ? 'succeeded' : 'declined' };
      });
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      throw error;
    }
  }

  private verifySignature(rawBody: Buffer, timestamp: string, signature: string) {
    const timestampMs = Number(timestamp) * 1000;
    if (!Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > 5 * 60 * 1000) throw new UnauthorizedException('Webhook timestamp outside allowed window');
    const expected = createHmac('sha256', process.env.SIM_WEBHOOK_SECRET ?? 'local-webhook-secret').update(`${timestamp}.${rawBody.toString('utf8')}`).digest('hex');
    const received = Buffer.from(signature ?? '', 'hex');
    if (received.length !== expected.length / 2 || !timingSafeEqual(received, Buffer.from(expected, 'hex'))) throw new UnauthorizedException('Invalid webhook signature');
  }
}
