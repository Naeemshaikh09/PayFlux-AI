import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { requestIdMiddleware } from './request-id.middleware';

describe('requestIdMiddleware', () => {
  it('preserves a valid incoming request ID', () => {
    const headers: Record<string, string> = {};
    const req = { header: (name: string) => name === 'x-request-id' ? 'checkout-123' : undefined };
    const res = { setHeader: (name: string, value: string) => { headers[name] = value; } };
    let called = false;
    requestIdMiddleware(req as never, res as never, () => { called = true; });
    assert.equal(headers['X-Request-Id'], 'checkout-123');
    assert.equal(called, true);
  });

  it('replaces an invalid incoming request ID with a UUID', () => {
    const headers: Record<string, string> = {};
    const req = { header: () => 'bad request id with spaces' };
    const res = { setHeader: (name: string, value: string) => { headers[name] = value; } };
    requestIdMiddleware(req as never, res as never, () => undefined);
    assert.notEqual(headers['X-Request-Id'], 'bad request id with spaces');
    assert.match(headers['X-Request-Id'], /^[0-9a-f-]{36}$/);
  });
});
