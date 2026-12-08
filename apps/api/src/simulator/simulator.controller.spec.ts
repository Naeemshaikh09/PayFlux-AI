import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SimulatorController } from './simulator.controller';

describe('SimulatorController', () => {
  it('requires the deterministic admin role', async () => {
    const controller = new SimulatorController();
    await assert.rejects(controller.setScenario({ headers: {} } as never), /Admin role required/);
  });

  it('validates and forwards a supported scenario', async () => {
    const controller = new SimulatorController();
    const originalFetch = globalThis.fetch;
    let requestBody = '';
    globalThis.fetch = async (_input, init) => {
      requestBody = String(init?.body ?? '');
      return new Response(JSON.stringify({ status: 'ok', scenario: 'outage' }), { status: 200 });
    };
    try {
      const result = await controller.setScenario({ headers: { 'x-actor-role': 'ADMIN' }, body: { scenario: 'outage' } } as never);
      assert.deepEqual(result, { status: 'ok', scenario: 'outage' });
      assert.equal(requestBody, JSON.stringify({ scenario: 'outage' }));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
