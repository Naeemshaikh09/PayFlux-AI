import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AgentService } from './agent.service';

describe('AgentService', () => {
  it('scopes evidence to the requested merchant', async () => {
    const calls: unknown[] = [];
    const prisma = {
      provider: { findUnique: async () => ({ id: 'provider-1', name: 'sim-a' }) },
      paymentAttempt: { findMany: async (args: unknown) => { calls.push(args); return [{ state: 'SUCCEEDED' }]; } },
      incident: { create: async ({ data }: { data: { id?: string } }) => ({ id: data.id ?? 'incident-1' }) },
      agentRun: { create: async () => ({ id: 'run-1', status: 'COMPLETED', model: 'deterministic-rules-v1' }) },
    };

    const result = await new AgentService(prisma as never).start('merchant-1');

    assert.equal(result.id, 'run-1');
    assert.deepEqual(calls[0], {
      where: { providerId: 'provider-1', intent: { merchantId: 'merchant-1' }, createdAt: (calls[0] as { where: { createdAt: unknown } }).where.createdAt },
      select: { state: true },
    });
  });
});
