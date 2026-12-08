import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PaymentWorker } from './payment-worker';

describe('PaymentWorker', () => {
  it('recovers an unknown capture through provider status inquiry', async () => {
    const updates: unknown[] = [];
    const outbox: unknown[] = [];
    const tx = {
      paymentAttempt: {
        findUnique: async () => ({ id: 'attempt-1', intentId: 'intent-1', state: 'UNKNOWN' }),
        update: async (args: unknown) => { updates.push(args); return args; },
      },
      paymentIntent: { update: async (args: unknown) => { updates.push(args); return args; } },
      outbox: { create: async (args: unknown) => { outbox.push(args); return args; } },
    };
    const prisma = {
      paymentAttempt: { findMany: async () => [{ id: 'attempt-1', providerKey: 'capture:attempt-1', state: 'UNKNOWN' }] },
      $transaction: async <T>(callback: (transaction: typeof tx) => Promise<T>) => callback(tx),
    };
    const ledger = { postSuccessfulPayment: async () => ({ posted: true, journalId: 'journal-1' }) };
    const worker = new PaymentWorker(prisma as never, ledger as never, {} as never);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ status: 'SUCCEEDED', provider_ref: 'sim_ref_1' }), { status: 200 });
    try {
      const recovered = await worker.recoverUnknown();
      assert.deepEqual(recovered, [{ attemptId: 'attempt-1', outcome: 'SUCCEEDED', intentId: 'intent-1' }]);
      assert.equal(updates.length, 2);
      assert.equal(outbox.length, 2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
