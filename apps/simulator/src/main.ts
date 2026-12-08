import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createHmac } from 'node:crypto';

type Scenario = 'healthy' | 'slow' | 'decline' | 'timeout_before' | 'timeout_after' | 'outage';
type Capture = { providerRef: string; amountMinor: string; currency: string; capturedAt: string };

const captures = new Map<string, Capture>();
let scenarioOverride: Scenario | null = null;
const port = Number(process.env.PORT ?? 4100);
const delayMs = Number(process.env.SIM_DELAY_MS ?? 1500);

function scenario(): Scenario {
  const value = scenarioOverride ?? process.env.SIM_SCENARIO ?? 'healthy';
  return ['healthy', 'slow', 'decline', 'timeout_before', 'timeout_after', 'outage'].includes(value)
    ? value as Scenario
    : 'healthy';
}

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

async function notifyWebhook(providerKey: string, capture: Capture) {
  const webhookUrl = process.env.SIM_WEBHOOK_URL;
  if (!webhookUrl) return;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const payload = JSON.stringify({ event_id: `capture:${providerKey}`, provider_key: providerKey, status: 'SUCCEEDED', provider_ref: capture.providerRef, amount_minor: capture.amountMinor, currency: capture.currency });
  const signature = createHmac('sha256', process.env.SIM_WEBHOOK_SECRET ?? 'local-webhook-secret').update(`${timestamp}.${payload}`).digest('hex');
  try {
    await fetch(webhookUrl, { method: 'POST', headers: { 'content-type': 'application/json', 'x-sim-timestamp': timestamp, 'x-sim-signature': signature }, body: payload });
  } catch {
    // Webhook delivery is at-least-once infrastructure; the provider capture remains authoritative.
  }
}

async function body(request: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) as Record<string, unknown> : {};
}

export async function handle(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
  if (request.method === 'GET' && url.pathname === '/health') {
    return json(response, 200, { status: 'ok', service: 'simulator', scenario: scenario(), simulated: true });
  }
  if (request.method === 'GET' && url.pathname === '/v1/export') {
    const from = Date.parse(url.searchParams.get('from') ?? '1970-01-01T00:00:00.000Z');
    const to = Date.parse(url.searchParams.get('to') ?? '2999-01-01T00:00:00.000Z');
    const rows = [...captures.values()].filter((capture) => {
      const capturedAt = Date.parse(capture.capturedAt);
      return capturedAt >= from && capturedAt < to;
    }).map((capture) => ({ provider_ref: capture.providerRef, amount_minor: capture.amountMinor, currency: capture.currency, captured_at: capture.capturedAt }));
    return json(response, 200, { rows });
  }
  if (request.method === 'POST' && url.pathname === '/v1/scenario') {
    let payload: Record<string, unknown>;
    try { payload = await body(request); } catch { return json(response, 400, { code: 'INVALID_JSON' }); }
    const requested = payload.scenario;
    const supported = ['healthy', 'slow', 'decline', 'timeout_before', 'timeout_after', 'outage'];
    if (typeof requested !== 'string' || !supported.includes(requested)) return json(response, 400, { code: 'INVALID_SCENARIO', supported });
    scenarioOverride = requested as Scenario;
    return json(response, 200, { status: 'ok', scenario: scenarioOverride });
  }
  if (request.method !== 'POST' || !['/v1/capture', '/v1/status'].includes(url.pathname)) {
    return json(response, 404, { code: 'NOT_FOUND' });
  }

  let payload: Record<string, unknown>;
  try { payload = await body(request); } catch { return json(response, 400, { code: 'INVALID_JSON' }); }
  const providerKey = typeof payload.provider_key === 'string' ? payload.provider_key : '';
  if (!providerKey) return json(response, 400, { code: 'PROVIDER_KEY_REQUIRED' });

  if (url.pathname === '/v1/status') {
    const capture = captures.get(providerKey);
    return capture ? json(response, 200, { status: 'SUCCEEDED', provider_ref: capture.providerRef, amount_minor: capture.amountMinor, currency: capture.currency })
      : json(response, 404, { status: 'NOT_FOUND' });
  }

  const existing = captures.get(providerKey);
  if (existing) return json(response, 200, { status: 'SUCCEEDED', provider_ref: existing.providerRef, amount_minor: existing.amountMinor, currency: existing.currency, replayed: true });
  const activeScenario = scenario();
  if (activeScenario === 'outage') return json(response, 503, { status: 'UNAVAILABLE', code: 'SIMULATED_OUTAGE' });
  if (activeScenario === 'decline') return json(response, 402, { status: 'DECLINED', code: 'SIMULATED_DECLINE' });
  if (activeScenario === 'timeout_before') return json(response, 504, { status: 'TIMEOUT', code: 'SIMULATED_TIMEOUT_BEFORE_PROCESSING' });
  if (activeScenario === 'slow') await new Promise((resolve) => setTimeout(resolve, delayMs));

  const capture: Capture = {
    providerRef: `sim_${randomUUID()}`,
    amountMinor: String(payload.amount_minor ?? ''),
    currency: String(payload.currency ?? ''),
    capturedAt: new Date().toISOString(),
  };
  captures.set(providerKey, capture);
  void notifyWebhook(providerKey, capture);
  if (activeScenario === 'timeout_after') return json(response, 504, { status: 'TIMEOUT', code: 'SIMULATED_TIMEOUT_AFTER_CAPTURE' });
  return json(response, 200, { status: 'SUCCEEDED', provider_ref: capture.providerRef, amount_minor: capture.amountMinor, currency: capture.currency });
}

export function createSimulatorServer() {
  return createServer((request, response) => { void handle(request, response).catch(() => json(response, 500, { code: 'SIMULATOR_ERROR' })); });
}

export function resetSimulatorState() {
  captures.clear();
  scenarioOverride = null;
}

if (require.main === module) {
  createSimulatorServer().listen(port, () => {
    console.log(`PayFlux simulator listening on http://localhost:${port}`);
  });
}
