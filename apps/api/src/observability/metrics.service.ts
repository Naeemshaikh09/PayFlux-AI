import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class MetricsService {
  constructor(private readonly prisma: PrismaService) {}

  async render() {
    const [providers, attemptGroups, openIncidents, pendingOutbox] = await Promise.all([
      this.prisma.provider.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.paymentAttempt.groupBy({ by: ['providerId', 'state'], _count: { _all: true } }),
      this.prisma.incident.count({ where: { status: 'OPEN' } }),
      this.prisma.outbox.count({ where: { publishedAt: null } }),
    ]);
    const names = new Map(providers.map((provider) => [provider.id, provider.name]));
    const lines = [
      '# HELP payflux_payment_attempt_total Payment attempts by provider and outcome.',
      '# TYPE payflux_payment_attempt_total counter',
      ...attemptGroups.map((group) => `payflux_payment_attempt_total{provider="${escapeLabel(names.get(group.providerId) ?? 'unknown')}",outcome="${group.state.toLowerCase()}"} ${group._count._all}`),
      '# HELP payflux_incidents_open Current open incidents.',
      '# TYPE payflux_incidents_open gauge',
      `payflux_incidents_open ${openIncidents}`,
      '# HELP payflux_outbox_pending Current unpublished outbox events.',
      '# TYPE payflux_outbox_pending gauge',
      `payflux_outbox_pending ${pendingOutbox}`,
    ];
    return `${lines.join('\n')}\n`;
  }
}

function escapeLabel(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
}
