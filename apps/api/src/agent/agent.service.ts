import { Injectable, NotFoundException } from '@nestjs/common';
import { AttemptState, PaymentIntentState } from '@prisma/client';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AgentService {
  constructor(private readonly prisma: PrismaService) {}

  async start(merchantId: string, providerName = 'sim-a') {
    const provider = await this.prisma.provider.findUnique({ where: { name: providerName } });
    if (!provider) throw new NotFoundException('Provider not found');
    const since = new Date(Date.now() - 15 * 60 * 1000);
    const attempts = await this.prisma.paymentAttempt.findMany({ where: { providerId: provider.id, intent: { merchantId }, createdAt: { gte: since } }, select: { state: true } });
    const total = attempts.length;
    const succeeded = attempts.filter((attempt) => attempt.state === AttemptState.SUCCEEDED).length;
    const declined = attempts.filter((attempt) => attempt.state === AttemptState.DECLINED).length;
    const unknown = attempts.filter((attempt) => attempt.state === AttemptState.UNKNOWN).length;
    const denominator = Math.max(total, 1);
    const unknownRate = unknown / denominator;
    const declineRate = declined / denominator;
    const severity = unknownRate >= 0.2 ? 'HIGH' : declineRate >= 0.5 ? 'MEDIUM' : 'LOW';
    const summary = total === 0 ? 'No recent payment attempts to analyze.' : `${provider.name} has ${total} recent attempts with ${succeeded} succeeded, ${declined} declined, and ${unknown} requiring review.`;
    const evidence = [{ id: `provider-health:${provider.id}:${since.toISOString()}`, type: 'attempt_summary', total, succeeded, declined, unknown, window_minutes: 15 }];
    const incident = await this.prisma.incident.create({ data: { merchantId, providerId: provider.id, severity, status: severity === 'LOW' ? 'CLOSED' : 'OPEN', summary, evidence } });
    const result = { incident_id: incident.id, summary, severity, hypotheses: unknownRate >= 0.2 ? [{ cause: 'provider timeouts or unavailable responses', evidence_ids: [evidence[0].id], confidence: 'medium' }] : [], recommended_action: { type: 'OBSERVE', provider_id: provider.id }, limitations: ['Deterministic mode uses persisted attempt states only.'], requires_approval: false };
    const run = await this.prisma.agentRun.create({ data: { incidentId: incident.id, status: 'COMPLETED', model: 'deterministic-rules-v1', evidence, result } });
    return { id: run.id, status: run.status, model: run.model, result };
  }

  async get(id: string, merchantId: string) {
    const run = await this.prisma.agentRun.findFirst({ where: { id, incident: { merchantId } }, include: { incident: true } });
    if (!run) throw new NotFoundException('Agent run not found');
    return { id: run.id, status: run.status, model: run.model, incident_id: run.incidentId, result: run.result, evidence: run.evidence, created_at: run.createdAt.toISOString() };
  }
}
