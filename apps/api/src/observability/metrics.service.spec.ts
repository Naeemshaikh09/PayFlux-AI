import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  it('renders low-cardinality counters and gauges without identifiers', async () => {
    const prisma = {
      provider: { findMany: async () => [{ id: 'provider-1', name: 'sim-a"\n' }] },
      paymentAttempt: { groupBy: async () => [{ providerId: 'provider-1', state: 'UNKNOWN', _count: { _all: 2 } }] },
      incident: { count: async () => 1 },
      outbox: { count: async () => 3 },
    };
    const output = await new MetricsService(prisma as never).render();
    assert.match(output, /payflux_payment_attempt_total\{provider="sim-a\\"\\n",outcome="unknown"\} 2/);
    assert.match(output, /payflux_incidents_open 1/);
    assert.match(output, /payflux_outbox_pending 3/);
    assert.doesNotMatch(output, /merchant|intent|request|payment_id/);
  });
});
