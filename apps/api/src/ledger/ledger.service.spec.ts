import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LedgerService } from './ledger.service';

describe('LedgerService', () => {
  test('creates one balanced journal for a successful attempt', async () => {
    const journals = new Map<string, { id: string }>();
    const entries: Array<{ side: string; amountMinor: bigint }> = [];
    const tx = {
      journal: {
        findUnique: async ({ where }: { where: { sourceEventId: string } }) => journals.get(where.sourceEventId) ?? null,
        create: async ({ data }: { data: { sourceEventId: string; entries: { create: Array<{ side: string; amountMinor: bigint }> } } }) => {
          const journal = { id: 'journal-1' };
          journals.set(data.sourceEventId, journal);
          entries.push(...data.entries.create);
          return journal;
        },
      },
      paymentAttempt: {
        findUnique: async () => ({ intent: { merchantId: 'merchant-1', amountMinor: 10000n, currency: 'INR' } }),
      },
      ledgerAccount: {
        upsert: async ({ create }: { create: { type: string } }) => ({ id: create.type }),
      },
    };
    const result = await new LedgerService().postSuccessfulPayment(tx as never, 'attempt-1', 'payment-attempt:attempt-1');
    assert.deepEqual(result, { posted: true, journalId: 'journal-1' });
    assert.equal(entries.length, 2);
    assert.equal(entries[0].side, 'DEBIT');
    assert.equal(entries[1].side, 'CREDIT');
    assert.equal(entries[0].amountMinor, entries[1].amountMinor);

    const replay = await new LedgerService().postSuccessfulPayment(tx as never, 'attempt-1', 'payment-attempt:attempt-1');
    assert.deepEqual(replay, { posted: false, journalId: 'journal-1' });
  });
});
