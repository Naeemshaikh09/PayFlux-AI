import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RoutingPolicy } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma.service';

type ProposalInput = { provider: string; weight: number; reason: string; evidence_ids: string[]; incident_id?: string };

@Injectable()
export class ProposalService {
  constructor(private readonly prisma: PrismaService) {}

  async create(merchantId: string, actorId: string, input: ProposalInput) {
    const provider = await this.prisma.provider.findUnique({ where: { name: input.provider } });
    if (!provider || !provider.enabled) throw new NotFoundException('Provider not found or disabled');
    const current = await this.prisma.routingPolicy.findFirst({ orderBy: { version: 'desc' } });
    if (!current) throw new ConflictException('No routing policy exists');
    if (input.incident_id) {
      const incident = await this.prisma.incident.findFirst({ where: { id: input.incident_id, merchantId } });
      if (!incident) throw new NotFoundException('Incident not found');
    }
    const diff = { provider: input.provider, target_weight: input.weight, reason: input.reason, evidence_ids: input.evidence_ids };
    const evidenceHash = createHash('sha256').update(JSON.stringify(input.evidence_ids)).digest('hex');
    const proposal = await this.prisma.proposal.create({ data: { merchantId, incidentId: input.incident_id, policyVersion: current.version, diff, evidenceHash, expiresAt: new Date(Date.now() + 10 * 60 * 1000), state: 'PENDING', createdBy: actorId } });
    await this.audit(merchantId, actorId, 'PROPOSAL_CREATED', proposal.id, proposal.id, { policy_version: current.version, evidence_hash: evidenceHash });
    return this.serialize(proposal);
  }

  async get(merchantId: string, id: string) {
    const proposal = await this.prisma.proposal.findFirst({ where: { id, merchantId }, include: { approval: true } });
    if (!proposal) throw new NotFoundException('Proposal not found');
    return this.serialize(proposal);
  }

  async approve(merchantId: string, id: string, approverId: string, role: string) {
    if (role !== 'ADMIN') throw new ForbiddenException('Admin approval required');
    const proposal = await this.prisma.proposal.findFirst({ where: { id, merchantId }, include: { approval: true } });
    if (!proposal) throw new NotFoundException('Proposal not found');
    if (proposal.createdBy === approverId) throw new ForbiddenException(' proposer cannot approve its own proposal');
    if (proposal.state !== 'PENDING' || proposal.expiresAt <= new Date()) throw new ConflictException('Proposal is stale or already decided');
    if (proposal.approval) throw new ConflictException('Proposal already approved');
    const approved = await this.prisma.$transaction(async (tx) => {
      const result = await tx.approval.create({ data: { proposalId: proposal.id, approverId } });
      await tx.proposal.update({ where: { id: proposal.id }, data: { state: 'APPROVED' } });
      await tx.auditEvent.create({ data: { merchantId, actorId: approverId, action: 'PROPOSAL_APPROVED', targetId: proposal.id, traceId: proposal.id, details: { policy_version: proposal.policyVersion } } });
      return result;
    });
    return { proposal_id: proposal.id, state: 'APPROVED', approver_id: approved.approverId, approved_at: approved.approvedAt.toISOString() };
  }

  async execute(merchantId: string, id: string, actorId: string, role: string) {
    if (role !== 'ADMIN') throw new ForbiddenException('Admin execution required');
    return this.prisma.$transaction(async (tx) => {
      const proposal = await tx.proposal.findFirst({ where: { id, merchantId }, include: { approval: true } });
      if (!proposal) throw new NotFoundException('Proposal not found');
      if (proposal.state !== 'APPROVED' || !proposal.approval || proposal.approval.consumedAt || proposal.expiresAt <= new Date()) throw new ConflictException('Approval is stale, missing, or already consumed');
      const current = await tx.routingPolicy.findFirst({ orderBy: { version: 'desc' } });
      if (!current || current.version !== proposal.policyVersion) throw new ConflictException('Routing policy changed since proposal creation');
      const diff = proposal.diff as { provider?: unknown; target_weight?: unknown; reason?: unknown; evidence_ids?: unknown };
      if (typeof diff.provider !== 'string' || typeof diff.target_weight !== 'number' || diff.target_weight < 0 || diff.target_weight > 1) throw new ConflictException('Proposal diff is invalid');
      const weights = current.weights && typeof current.weights === 'object' && !Array.isArray(current.weights) ? { ...(current.weights as Record<string, unknown>), [diff.provider]: diff.target_weight } : { [diff.provider]: diff.target_weight };
      const nextWeights = JSON.parse(JSON.stringify(weights)) as Prisma.InputJsonValue;
      const policy = await tx.routingPolicy.create({ data: { version: current.version + 1, weights: nextWeights, createdBy: merchantId } });
      await tx.approval.update({ where: { id: proposal.approval.id }, data: { consumedAt: new Date() } });
      await tx.proposal.update({ where: { id: proposal.id }, data: { state: 'EXECUTED' } });
      await tx.auditEvent.create({ data: { merchantId, actorId, action: 'PROPOSAL_EXECUTED', targetId: proposal.id, traceId: proposal.id, details: { from_policy_version: current.version, to_policy_version: policy.version, provider: diff.provider, target_weight: diff.target_weight } } });
      return { proposal_id: proposal.id, state: 'EXECUTED', policy_version: policy.version, weights: policy.weights };
    });
  }

  private async audit(merchantId: string, actorId: string, action: string, targetId: string, traceId: string, details: Prisma.InputJsonValue) {
    await this.prisma.auditEvent.create({ data: { merchantId, actorId, action, targetId, traceId, details } });
  }

  private serialize(proposal: { id: string; state: string; policyVersion: number; diff: Prisma.JsonValue; evidenceHash: string; expiresAt: Date; createdBy: string; approval?: { approverId: string; approvedAt: Date; consumedAt: Date | null } | null }) {
    return { id: proposal.id, state: proposal.state, policy_version: proposal.policyVersion, diff: proposal.diff, evidence_hash: proposal.evidenceHash, expires_at: proposal.expiresAt.toISOString(), created_by: proposal.createdBy, approval: proposal.approval ? { approver_id: proposal.approval.approverId, approved_at: proposal.approval.approvedAt.toISOString(), consumed_at: proposal.approval.consumedAt?.toISOString() ?? null } : null };
  }
}
