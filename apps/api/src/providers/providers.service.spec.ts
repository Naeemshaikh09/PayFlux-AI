import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ProvidersService } from './providers.service';

describe('ProvidersService', () => {
  it('scopes provider health attempts to the merchant', async () => {
    let query: unknown;
    const prisma = {
      provider: { findMany: async () => [{ id: 'provider-1', name: 'sim-a' }] },
      paymentAttempt: { findMany: async (args: unknown) => { query = args; return [{ state: 'SUCCEEDED' }]; } },
    };
    const result = await new ProvidersService(prisma as never).health('merchant-1');
    assert.equal(result[0].total, 1);
    assert.deepEqual(query, { where: { providerId: 'provider-1', intent: { merchantId: 'merchant-1' }, createdAt: (query as { where: { createdAt: unknown } }).where.createdAt }, select: { state: true } });
  });
});
