import { Injectable } from '@nestjs/common';
import { Prisma, Provider, PaymentIntent } from '@prisma/client';

@Injectable()
export class RoutingService {
  async selectProvider(tx: Prisma.TransactionClient, intent: PaymentIntent): Promise<{ provider: Provider; policyVersion: number; metricsSnapshot: Prisma.InputJsonValue } | null> {
    const [providers, policy] = await Promise.all([
      tx.provider.findMany({ where: { enabled: true }, orderBy: { name: 'asc' } }),
      tx.routingPolicy.findFirst({ orderBy: { version: 'desc' } }),
    ]);
    if (!providers.length) return null;
    const weights = policy?.weights && typeof policy.weights === 'object' && !Array.isArray(policy.weights) ? policy.weights as Record<string, unknown> : {};
    const eligible = providers.filter((provider) => {
      const capabilities = provider.capabilities as { currencies?: unknown; methods?: unknown };
      return Array.isArray(capabilities.currencies) && capabilities.currencies.includes(intent.currency)
        && Array.isArray(capabilities.methods) && capabilities.methods.includes(intent.method);
    });
    const since = new Date(Date.now() - 5 * 60 * 1000);
    const metrics = await Promise.all(eligible.map(async (provider) => {
      const attempts = await tx.paymentAttempt.findMany({ where: { providerId: provider.id, createdAt: { gte: since } }, select: { state: true } });
      const infrastructureFailures = attempts.filter((attempt) => attempt.state === 'UNKNOWN').length;
      return { provider, sampleCount: attempts.length, infrastructureFailures };
    }));
    const healthy = metrics.filter(({ sampleCount, infrastructureFailures }) => sampleCount < 20 || infrastructureFailures / sampleCount < 0.5);
    const candidates = (healthy.length ? healthy : metrics).map((item) => item.provider);
    const provider = [...candidates].sort((a, b) => Number(weights[b.name] ?? 0) - Number(weights[a.name] ?? 0) || a.name.localeCompare(b.name))[0];
    const selected = metrics.find((item) => item.provider.id === provider.id);
    return { provider, policyVersion: policy?.version ?? 0, metricsSnapshot: JSON.parse(JSON.stringify({ mode: 'deterministic_weighted_circuit_breaker', weights, eligible_provider_count: eligible.length, healthy_provider_count: healthy.length, selected_provider: provider.name, selected_sample_count: selected?.sampleCount ?? 0, selected_infrastructure_failures: selected?.infrastructureFailures ?? 0 })) as Prisma.InputJsonValue };
  }
}
