import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MetricsController } from './metrics.controller';

describe('MetricsController', () => {
  it('requires the deterministic admin role for global metrics', async () => {
    const controller = new MetricsController({ render: async () => 'metrics' } as never);
    assert.throws(() => controller.render({ headers: {} } as never), /Admin role required/);
    assert.equal(await controller.render({ headers: { 'x-actor-role': 'ADMIN' } } as never), 'metrics');
  });
});
