import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { IncidentsController } from './incidents.controller';

describe('IncidentsController', () => {
  it('lists only the authenticated merchant incidents and supports status filtering', async () => {
    let query: unknown;
    const prisma = { incident: { findMany: async (args: unknown) => { query = args; return [{ id: 'incident-1', providerId: 'provider-1', severity: 'HIGH', status: 'OPEN', summary: 'Timeouts', evidence: {}, openedAt: new Date('2026-01-01T00:00:00.000Z') }]; } } };
    const controller = new IncidentsController(prisma as never);
    const result = await controller.list({ merchantId: 'merchant-1' } as never, 'OPEN');

    assert.equal(result[0].created_at, '2026-01-01T00:00:00.000Z');
    assert.deepEqual(query, {
      where: { merchantId: 'merchant-1', status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      take: 100,
      select: { id: true, providerId: true, severity: true, status: true, summary: true, evidence: true, openedAt: true },
    });
  });

  it('rejects an unsupported status filter', async () => {
    const controller = new IncidentsController({ incident: { findMany: async () => [] } } as never);
    await assert.rejects(controller.list({ merchantId: 'merchant-1' } as never, 'UNKNOWN'), /Invalid incident status/);
  });
});
