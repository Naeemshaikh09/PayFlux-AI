import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ReconciliationService } from './reconciliation.service';

describe('ReconciliationService', () => {
  it('creates a review case for a provider-only capture', async () => {
    let createdData: unknown;
    const prisma = {
      provider: { findUnique: async () => ({ id: 'provider-1', name: 'sim-a' }) },
      reconciliationRun: {
        findUnique: async () => null,
        create: async ({ data }: { data: unknown }) => { createdData = data; return { id: 'run-1' }; },
        findFirst: async () => ({ id: 'run-1', provider: { name: 'sim-a' }, periodStart: new Date('2026-01-01T00:00:00.000Z'), periodEnd: new Date('2026-01-02T00:00:00.000Z'), status: 'REVIEW_REQUIRED', cases: [{ id: 'case-1', type: 'PROVIDER_ONLY', status: 'OPEN', evidence: {} }] }),
      },
      paymentAttempt: { findMany: async () => [{ providerRef: 'internal-ref', intentId: 'intent-1', intent: { amountMinor: 100n, currency: 'INR' } }] },
    };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ rows: [{ provider_ref: 'provider-ref', amount_minor: '100', currency: 'INR', captured_at: '2026-01-01T01:00:00.000Z' }] }), { status: 200 });
    try {
      const result = await new ReconciliationService(prisma as never).start('merchant-1', 'sim-a', '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
      assert.equal(result.status, 'REVIEW_REQUIRED');
      assert.equal(result.cases[0].type, 'PROVIDER_ONLY');
      assert.equal((createdData as { merchantId: string }).merchantId, 'merchant-1');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('rejects an invalid reconciliation period', async () => {
    const service = new ReconciliationService({} as never);
    await assert.rejects(service.start('merchant-1', 'sim-a', '2026-01-02T00:00:00.000Z', '2026-01-01T00:00:00.000Z'), /period_start must be before period_end/);
  });
});
