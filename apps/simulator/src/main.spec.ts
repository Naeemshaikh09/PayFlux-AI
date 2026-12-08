import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AddressInfo } from 'node:net';
import { createSimulatorServer, resetSimulatorState } from './main';

const originalScenario = process.env.SIM_SCENARIO;

async function withServer(run: (baseUrl: string) => Promise<void>) {
  const server = createSimulatorServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as AddressInfo;
  try { await run(`http://127.0.0.1:${address.port}`); } finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

afterEach(() => {
  resetSimulatorState();
  if (originalScenario === undefined) delete process.env.SIM_SCENARIO;
  else process.env.SIM_SCENARIO = originalScenario;
});

describe('simulator scenarios', () => {
  it('allows the sandbox scenario to be changed through the control endpoint', async () => {
    await withServer(async (baseUrl) => {
      const control = await fetch(`${baseUrl}/v1/scenario`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scenario: 'decline' }) });
      assert.equal(control.status, 200);
      assert.equal((await (await fetch(`${baseUrl}/health`)).json() as { scenario: string }).scenario, 'decline');
      const invalid = await fetch(`${baseUrl}/v1/scenario`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scenario: 'unknown' }) });
      assert.equal(invalid.status, 400);
    });
  });

  it('captures healthy payments, replays them, and exposes status/export', async () => {
    process.env.SIM_SCENARIO = 'healthy';
    await withServer(async (baseUrl) => {
      const payload = { provider_key: 'capture:test-healthy', amount_minor: '10000', currency: 'INR' };
      const first = await fetch(`${baseUrl}/v1/capture`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      const firstBody = await first.json() as { status: string; provider_ref: string };
      assert.equal(first.status, 200);
      assert.equal(firstBody.status, 'SUCCEEDED');
      const replay = await fetch(`${baseUrl}/v1/capture`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      assert.equal((await replay.json() as { replayed?: boolean }).replayed, true);
      const status = await fetch(`${baseUrl}/v1/status`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider_key: payload.provider_key }) });
      assert.equal((await status.json() as { provider_ref: string }).provider_ref, firstBody.provider_ref);
      const exported = await fetch(`${baseUrl}/v1/export`);
      assert.equal((await exported.json() as { rows: unknown[] }).rows.length, 1);
    });
  });

  it('keeps decline and timeout-before-capture out of the capture ledger', async () => {
    await withServer(async (baseUrl) => {
      for (const scenario of ['decline', 'timeout_before'] as const) {
        process.env.SIM_SCENARIO = scenario;
        const response = await fetch(`${baseUrl}/v1/capture`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider_key: `capture:${scenario}`, amount_minor: '10000', currency: 'INR' }) });
        assert.equal(response.status, scenario === 'decline' ? 402 : 504);
        const status = await fetch(`${baseUrl}/v1/status`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider_key: `capture:${scenario}` }) });
        assert.equal(status.status, 404);
      }
    });
  });

  it('records timeout-after-capture so recovery can discover the success', async () => {
    process.env.SIM_SCENARIO = 'timeout_after';
    await withServer(async (baseUrl) => {
      const payload = { provider_key: 'capture:test-timeout-after', amount_minor: '2500', currency: 'INR' };
      const response = await fetch(`${baseUrl}/v1/capture`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      assert.equal(response.status, 504);
      const status = await fetch(`${baseUrl}/v1/status`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider_key: payload.provider_key }) });
      const body = await status.json() as { status: string; amount_minor: string };
      assert.equal(body.status, 'SUCCEEDED');
      assert.equal(body.amount_minor, payload.amount_minor);
    });
  });
});
