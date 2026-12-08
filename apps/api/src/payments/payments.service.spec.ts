import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { PaymentsService } from './payments.service';

const intent = {
  id: 'intent-1',
  state: 'CREATED' as const,
  amountMinor: 10000n,
  currency: 'INR',
  method: 'SIM_UPI',
};

function serviceWithTransaction() {
  const calls: string[] = [];
  const tx = {
    paymentIntent: { create: async () => { calls.push('intent'); return intent; } },
    idempotencyKey: { create: async () => { calls.push('idempotency'); return {}; } },
    outbox: { create: async () => { calls.push('outbox'); return {}; } },
  };
  const prisma = {
    idempotencyKey: { findUnique: async () => null },
    $transaction: async (callback: (client: typeof tx) => unknown) => callback(tx),
  };
  return { service: new PaymentsService(prisma as never), calls };
}

describe('PaymentsService', () => {
  it('rejects invalid amount before touching the database', async () => {
    const { service } = serviceWithTransaction();
    await assert.rejects(
      service.createIntent({ amount_minor: '0', currency: 'INR', method: 'SIM_UPI' }, 'key-1'),
      (error: unknown) => error instanceof BadRequestException,
    );
  });

  it('serializes minor units and writes the outbox in the transaction', async () => {
    const { service, calls } = serviceWithTransaction();
    const result = await service.createIntent(
      { amount_minor: '10000', currency: 'INR', method: 'SIM_UPI' },
      'key-1',
    );

    assert.deepEqual(result.intent, {
      id: 'intent-1',
      state: 'CREATED',
      amount_minor: '10000',
      currency: 'INR',
      method: 'SIM_UPI',
    });
    assert.deepEqual(calls, ['intent', 'idempotency', 'outbox']);
  });
});
