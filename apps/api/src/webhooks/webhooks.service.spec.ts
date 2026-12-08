import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { WebhooksService } from './webhooks.service';

const service = new WebhooksService({} as never, {} as never);

describe('WebhooksService validation', () => {
  test('rejects stale timestamps before database access', async () => {
    await assert.rejects(
      service.ingest('sim-a', Buffer.from('{}'), String(Math.floor(Date.now() / 1000) - 600), '00'),
      /outside allowed window/,
    );
  });

  test('rejects invalid signatures before parsing the event', async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    await assert.rejects(service.ingest('sim-a', Buffer.from('{}'), timestamp, '00'), /Invalid webhook signature/);
  });

  test('rejects malformed signed amounts before database access', async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const raw = JSON.stringify({ event_id: 'evt-1', provider_key: 'capture-1', status: 'SUCCEEDED', amount_minor: '0', currency: 'INR' });
    const signature = createHmac('sha256', process.env.SIM_WEBHOOK_SECRET ?? 'local-webhook-secret').update(`${timestamp}.${raw}`).digest('hex');
    await assert.rejects(service.ingest('sim-a', Buffer.from(raw), timestamp, signature), /Invalid webhook amount/);
  });
});

describe('WebhooksService processing', () => {
  function signedEvent(event: Record<string, unknown>) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const raw = JSON.stringify(event);
    const signature = createHmac('sha256', process.env.SIM_WEBHOOK_SECRET ?? 'local-webhook-secret').update(`${timestamp}.${raw}`).digest('hex');
    return { raw: Buffer.from(raw), timestamp, signature };
  }

  test('accepts duplicate events without reprocessing them', async () => {
    const prisma = {
      provider: { findUnique: async () => ({ id: 'provider-1' }) },
      $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({ webhookEvent: { findUnique: async () => ({ id: 'webhook-1' }) } }),
    };
    const event = signedEvent({ event_id: 'evt-duplicate', provider_key: 'capture-1', status: 'SUCCEEDED', amount_minor: '100', currency: 'INR' });
    const result = await new WebhooksService(prisma as never, {} as never).ingest('sim-a', event.raw, event.timestamp, event.signature);
    assert.deepEqual(result, { duplicate: true, status: 'accepted' });
  });

  test('posts a ledger and durable events for a successful webhook', async () => {
    const outbox: unknown[] = [];
    const tx = {
      webhookEvent: { findUnique: async () => null, create: async () => ({ id: 'webhook-1' }) },
      paymentAttempt: { findUnique: async () => ({ id: 'attempt-1', intentId: 'intent-1', state: 'SUBMITTED', intent: { amountMinor: 100n, currency: 'INR' } }), update: async () => ({}) },
      paymentIntent: { update: async () => ({}) },
      outbox: { create: async (args: unknown) => { outbox.push(args); return args; } },
    };
    const prisma = { provider: { findUnique: async () => ({ id: 'provider-1' }) }, $transaction: async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx) };
    const ledger = { postSuccessfulPayment: async () => ({ posted: true, journalId: 'journal-1' }) };
    const event = signedEvent({ event_id: 'evt-success', provider_key: 'capture-1', status: 'SUCCEEDED', provider_ref: 'sim-ref-1', amount_minor: '100', currency: 'INR' });
    const result = await new WebhooksService(prisma as never, ledger as never).ingest('sim-a', event.raw, event.timestamp, event.signature);
    assert.deepEqual(result, { duplicate: false, status: 'succeeded' });
    assert.equal(outbox.length, 2);
  });
});
