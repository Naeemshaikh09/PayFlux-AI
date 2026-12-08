import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AuthService, DEMO_MERCHANT_ID } from './auth.service';

const apiKey = 'merchant-key';
const hash = createHash('sha256').update(apiKey).digest('hex');

describe('AuthService', () => {
  it('resolves an active merchant from a hashed API key', async () => {
    const prisma = { apiKey: { findUnique: async () => ({ merchantId: 'merchant-2', revokedAt: null, merchant: { status: 'ACTIVE' } }) } };
    assert.equal(await new AuthService(prisma as never).merchantIdFromApiKey(apiKey), 'merchant-2');
    assert.equal(hash.length, 64);
  });

  it('rejects revoked or suspended credentials', async () => {
    const prisma = { apiKey: { findUnique: async () => ({ merchantId: 'merchant-2', revokedAt: new Date(), merchant: { status: 'ACTIVE' } }) } };
    await assert.rejects(new AuthService(prisma as never).merchantIdFromApiKey(apiKey), (error: unknown) => error instanceof UnauthorizedException);
    const suspended = { apiKey: { findUnique: async () => ({ merchantId: 'merchant-2', revokedAt: null, merchant: { status: 'SUSPENDED' } }) } };
    await assert.rejects(new AuthService(suspended as never).merchantIdFromApiKey(apiKey), (error: unknown) => error instanceof UnauthorizedException);
  });

  it('allows the local demo fallback only in development', async () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    assert.equal(await new AuthService({} as never).merchantIdFromApiKey(), DEMO_MERCHANT_ID);
    process.env.NODE_ENV = 'test';
    await assert.rejects(new AuthService({} as never).merchantIdFromApiKey(), (error: unknown) => error instanceof UnauthorizedException);
    process.env.NODE_ENV = original;
  });
});
