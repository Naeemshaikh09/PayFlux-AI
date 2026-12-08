import { ConflictException, Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PaymentIntentState, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { CreatePaymentBody, PaymentResponse } from './payment.types';
import { DEMO_MERCHANT_ID } from '../auth/auth.service';

function canonicalPayload(body: CreatePaymentBody): string {
  return JSON.stringify({
    amount_minor: body.amount_minor,
    currency: body.currency,
    method: body.method,
  });
}

function payloadHash(body: CreatePaymentBody): string {
  return createHash('sha256').update(canonicalPayload(body)).digest('hex');
}

function toResponse(intent: {
  id: string;
  state: PaymentIntentState;
  amountMinor: bigint;
  currency: string;
  method: string;
  attempts?: Array<{
    id: string;
    providerId: string;
    state: string;
    providerRef: string | null;
  }>;
}): PaymentResponse {
  return {
    id: intent.id,
    state: intent.state,
    amount_minor: intent.amountMinor.toString(),
    currency: intent.currency,
    method: intent.method,
    ...(intent.attempts
      ? {
          attempts: intent.attempts.map((attempt) => ({
            id: attempt.id,
            provider_id: attempt.providerId,
            state: attempt.state,
            provider_ref: attempt.providerRef,
          })),
        }
      : {}),
  };
}

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async createIntent(body: CreatePaymentBody, idempotencyKey: string, merchantId = DEMO_MERCHANT_ID) {
    this.validate(body, idempotencyKey);
    const hash = payloadHash(body);

    const existing = await this.prisma.idempotencyKey.findUnique({
      where: { merchantId_key: { merchantId, key: idempotencyKey } },
      include: { intent: true },
    });

    if (existing) {
      if (existing.payloadHash !== hash) {
        throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED' });
      }
      return { intent: toResponse(existing.intent), replayed: true };
    }

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const intent = await tx.paymentIntent.create({
          data: {
            merchantId,
            amountMinor: BigInt(body.amount_minor),
            currency: body.currency,
            method: body.method,
            state: PaymentIntentState.CREATED,
          },
        });

        await tx.idempotencyKey.create({
          data: { merchantId, key: idempotencyKey, payloadHash: hash, intentId: intent.id },
        });

        await tx.outbox.create({
          data: {
            aggregateId: intent.id,
            eventType: 'PAYMENT_CREATED',
            payload: { event_id: intent.id, type: 'payment.created', aggregate_id: intent.id },
          },
        });

        return intent;
      });

      return { intent: toResponse(result), replayed: false };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const concurrent = await this.prisma.idempotencyKey.findUnique({
          where: { merchantId_key: { merchantId, key: idempotencyKey } },
          include: { intent: true },
        });
        if (concurrent?.payloadHash === hash) {
          return { intent: toResponse(concurrent.intent), replayed: true };
        }
        throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED' });
      }
      throw error;
    }
  }

  async getIntent(id: string, merchantId = DEMO_MERCHANT_ID) {
    const intent = await this.prisma.paymentIntent.findFirst({
      where: { id, merchantId },
      include: { attempts: true },
    });
    if (!intent) throw new NotFoundException();
    return toResponse(intent);
  }

  private validate(body: CreatePaymentBody, idempotencyKey: string) {
    if (!idempotencyKey || idempotencyKey.length > 128) {
      throw new BadRequestException('Idempotency-Key is required and must be at most 128 characters');
    }
    if (!/^\d+$/.test(body.amount_minor) || BigInt(body.amount_minor) <= 0n) {
      throw new BadRequestException('amount_minor must be a positive integer string');
    }
    if (!/^[A-Z]{3}$/.test(body.currency) || body.currency !== 'INR') {
      throw new BadRequestException('currency must be INR in the MVP');
    }
    if (body.method !== 'SIM_UPI') {
      throw new BadRequestException('method must be SIM_UPI in the MVP');
    }
  }
}
