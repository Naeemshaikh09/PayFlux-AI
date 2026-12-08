import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AttemptState, Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma.service';

type ExportRow = { provider_ref: string; amount_minor: string; currency: string; captured_at: string };

@Injectable()
export class ReconciliationService {
  constructor(private readonly prisma: PrismaService) {}

  async start(merchantId: string, providerName: string, periodStart: string, periodEnd: string) {
    const start = new Date(periodStart);
    const end = new Date(periodEnd);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) {
      throw new BadRequestException('period_start must be before period_end');
    }
    const provider = await this.prisma.provider.findUnique({ where: { name: providerName } });
    if (!provider) throw new NotFoundException('Provider not found');

    const response = await fetch(`${process.env.SIMULATOR_URL ?? 'http://localhost:4100'}/v1/export?provider=${encodeURIComponent(providerName)}&from=${encodeURIComponent(start.toISOString())}&to=${encodeURIComponent(end.toISOString())}`);
    if (!response.ok) throw new BadRequestException('Provider export unavailable');
    const payload = await response.json() as { rows?: ExportRow[] };
    const rows = (payload.rows ?? []).sort((a, b) => a.provider_ref.localeCompare(b.provider_ref));
    const exportHash = createHash('sha256').update(JSON.stringify(rows)).digest('hex');

    const existing = await this.prisma.reconciliationRun.findUnique({ where: { merchantId_providerId_periodStart_periodEnd_exportHash: { merchantId, providerId: provider.id, periodStart: start, periodEnd: end, exportHash } } });
    if (existing) return this.get(existing.id, merchantId);

    const internal = await this.prisma.paymentAttempt.findMany({
      where: { providerId: provider.id, state: AttemptState.SUCCEEDED, providerRef: { not: null }, intent: { merchantId, createdAt: { gte: start, lt: end } } },
      include: { intent: true },
    });
    const internalByRef = new Map(internal.filter((attempt) => attempt.providerRef).map((attempt) => [attempt.providerRef as string, attempt]));
    const cases: Array<{ intentId?: string; type: string; evidence: Prisma.InputJsonValue }> = [];
    for (const row of rows) {
      const attempt = internalByRef.get(row.provider_ref);
      if (!attempt) {
        cases.push({ type: 'PROVIDER_ONLY', evidence: row as unknown as Prisma.InputJsonValue });
      } else if (attempt.intent.amountMinor.toString() !== row.amount_minor || attempt.intent.currency !== row.currency) {
        cases.push({ intentId: attempt.intentId, type: 'AMOUNT_OR_CURRENCY_MISMATCH', evidence: { provider: row, internal: { amount_minor: attempt.intent.amountMinor.toString(), currency: attempt.intent.currency } } });
      }
    }
    const providerRefs = new Set(rows.map((row) => row.provider_ref));
    for (const attempt of internal) {
      if (attempt.providerRef && !providerRefs.has(attempt.providerRef)) cases.push({ intentId: attempt.intentId, type: 'INTERNAL_ONLY', evidence: { provider_ref: attempt.providerRef } });
    }

    const run = await this.prisma.reconciliationRun.create({
      data: {
        merchantId,
        providerId: provider.id,
        periodStart: start,
        periodEnd: end,
        exportHash,
        status: cases.length ? 'REVIEW_REQUIRED' : 'MATCHED',
        cases: { create: cases.map((item) => ({ intentId: item.intentId, type: item.type, status: 'OPEN', evidence: item.evidence })) },
      },
    });
    return this.get(run.id, merchantId);
  }

  async get(id: string, merchantId: string) {
    const run = await this.prisma.reconciliationRun.findFirst({ where: { id, merchantId }, include: { cases: true, provider: true } });
    if (!run) throw new NotFoundException('Reconciliation run not found');
    return { id: run.id, provider: run.provider.name, period_start: run.periodStart.toISOString(), period_end: run.periodEnd.toISOString(), status: run.status, cases: run.cases };
  }
}
