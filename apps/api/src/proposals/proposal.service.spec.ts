import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ProposalService } from './proposal.service';

const proposal = {
  id: 'proposal-1', merchantId: 'merchant-1', incidentId: null, policyVersion: 4,
  diff: { provider: 'sim-a', target_weight: 0.8, reason: 'recovery', evidence_ids: ['metric-1'] },
  evidenceHash: 'hash', expiresAt: new Date(Date.now() + 60_000), state: 'PENDING', createdBy: 'ops-1', createdAt: new Date(),
};

describe('ProposalService', () => {
  it('creates an expiring proposal tied to the current policy', async () => {
    const created = { ...proposal };
    const prisma = {
      provider: { findUnique: async () => ({ id: 'provider-1', enabled: true }) },
      routingPolicy: { findFirst: async () => ({ version: 4 }) },
      proposal: { create: async () => created },
      auditEvent: { create: async () => ({}) },
    };
    const result = await new ProposalService(prisma as never).create('merchant-1', 'ops-1', { provider: 'sim-a', weight: 0.8, reason: 'recovery', evidence_ids: ['metric-1'] });
    assert.equal(result.state, 'PENDING');
    assert.equal(result.policy_version, 4);
    assert.equal((result.diff as { provider: string }).provider, 'sim-a');
  });

  it('requires a different admin to approve a proposal', async () => {
    const prisma = { proposal: { findFirst: async () => ({ ...proposal, approval: null }) } };
    const service = new ProposalService(prisma as never);
    await assert.rejects(service.approve('merchant-1', proposal.id, 'ops-1', 'ADMIN'), (error: unknown) => error instanceof ForbiddenException);
    await assert.rejects(service.approve('merchant-1', proposal.id, 'admin-1', 'OPS'), (error: unknown) => error instanceof ForbiddenException);
  });

  it('rejects stale approvals and policy changes before mutation', async () => {
    const stale = { ...proposal, state: 'APPROVED', expiresAt: new Date(Date.now() - 1), approval: { id: 'approval-1', approverId: 'admin-1', consumedAt: null } };
    const prisma = { $transaction: async (callback: (tx: unknown) => unknown) => callback({ proposal: { findFirst: async () => stale } }) };
    await assert.rejects(new ProposalService(prisma as never).execute('merchant-1', proposal.id, 'admin-1', 'ADMIN'), (error: unknown) => error instanceof ConflictException);

    const changed = { ...proposal, state: 'APPROVED', approval: { id: 'approval-1', approverId: 'admin-1', consumedAt: null } };
    const changedPrisma = { $transaction: async (callback: (tx: unknown) => unknown) => callback({ proposal: { findFirst: async () => changed }, routingPolicy: { findFirst: async () => ({ version: 5 }) } }) };
    await assert.rejects(new ProposalService(changedPrisma as never).execute('merchant-1', proposal.id, 'admin-1', 'ADMIN'), (error: unknown) => error instanceof ConflictException);
  });
});
