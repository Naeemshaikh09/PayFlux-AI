import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';

test('PostgreSQL schema enforces core payment and ledger invariants', async (context) => {
  if (!process.env.DATABASE_URL) {
    context.skip('DATABASE_URL is required for integration tests');
    return;
  }
  const prisma = new PrismaClient();
  await prisma.$connect();
  const merchantId = randomUUID();
  const otherMerchantId = randomUUID();
  const providerId = randomUUID();
  const intentId = randomUUID();
  const attemptId = randomUUID();
  const journalId = randomUUID();
  const providerAccountId = randomUUID();
  const payableAccountId = randomUUID();
  try {
    await prisma.merchant.create({ data: { id: merchantId, name: 'Integration Merchant' } });
    await prisma.merchant.create({ data: { id: otherMerchantId, name: 'Other Integration Merchant' } });
    await prisma.provider.create({ data: { id: providerId, name: `integration-${providerId}`, capabilities: { currencies: ['INR'], methods: ['SIM_UPI'] } } });
    await prisma.routingPolicy.create({ data: { version: 900000 + Math.floor(Math.random() * 9999), weights: {}, createdBy: merchantId } });
    await prisma.paymentIntent.create({ data: { id: intentId, merchantId, amountMinor: 100n, currency: 'INR', method: 'SIM_UPI' } });
    await prisma.paymentAttempt.create({ data: { id: attemptId, intentId, providerId, providerKey: `integration-key-${attemptId}` } });

    assert.equal(await prisma.paymentIntent.findFirst({ where: { id: intentId, merchantId: otherMerchantId } }), null);

    await assert.rejects(prisma.paymentAttempt.create({ data: { intentId, providerId, providerKey: `integration-key-${attemptId}` } }));
    await assert.rejects(prisma.paymentIntent.create({ data: { merchantId, amountMinor: 0n, currency: 'INR', method: 'SIM_UPI' } }));

    await assert.rejects(prisma.$transaction(async (tx) => {
      await tx.journal.create({ data: { id: journalId, sourceEventId: `integration-journal-${journalId}`, currency: 'INR' } });
      await tx.ledgerAccount.create({ data: { id: providerAccountId, merchantId, type: 'PROVIDER_RECEIVABLE', currency: 'INR' } });
      await tx.ledgerAccount.create({ data: { id: payableAccountId, merchantId, type: 'MERCHANT_PAYABLE', currency: 'INR' } });
      await tx.ledgerEntry.create({ data: { journalId, accountId: providerAccountId, side: 'DEBIT', amountMinor: 100n } });
      await tx.ledgerEntry.create({ data: { journalId, accountId: payableAccountId, side: 'CREDIT', amountMinor: 99n } });
    }));
  } finally {
    await prisma.ledgerEntry.deleteMany({ where: { journalId } });
    await prisma.ledgerAccount.deleteMany({ where: { id: { in: [providerAccountId, payableAccountId] } } });
    await prisma.journal.deleteMany({ where: { id: journalId } });
    await prisma.paymentAttempt.deleteMany({ where: { id: attemptId } });
    await prisma.paymentIntent.deleteMany({ where: { id: intentId } });
    await prisma.routingPolicy.deleteMany({ where: { createdBy: merchantId } });
    await prisma.provider.deleteMany({ where: { id: providerId } });
    await prisma.merchant.deleteMany({ where: { id: merchantId } });
    await prisma.merchant.deleteMany({ where: { id: otherMerchantId } });
    await prisma.$disconnect();
  }
});
