import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

function hostFor(exception: unknown) {
  let responseBody: unknown;
  let statusCode: number | undefined;
  const response = { status: (status: number) => { statusCode = status; return { json: (body: unknown) => { responseBody = body; } }; } };
  const request = { url: '/api/v1/payments', requestId: 'trace-123' };
  new HttpExceptionFilter().catch(exception, { switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }) } as never);
  return { responseBody, statusCode };
}

describe('HttpExceptionFilter', () => {
  it('redacts unexpected errors while retaining the trace ID', () => {
    const result = hostFor(new Error('database password leaked'));
    assert.equal(result.statusCode, 500);
    assert.deepEqual(result.responseBody, { statusCode: 500, code: 'INTERNAL_ERROR', message: 'Internal server error', path: '/api/v1/payments', trace_id: 'trace-123' });
  });

  it('returns a stable client error shape', () => {
    const result = hostFor(new BadRequestException('Invalid amount'));
    assert.equal(result.statusCode, 400);
    assert.deepEqual(result.responseBody, { statusCode: 400, code: 'REQUEST_INVALID', message: 'Request failed', path: '/api/v1/payments', trace_id: 'trace-123' });
  });
});
