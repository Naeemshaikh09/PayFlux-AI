import { Injectable } from '@nestjs/common';
import { AttemptState } from '@prisma/client';
import { PrismaService } from '../prisma.service';

@Injectable()
export class ProvidersService {
  constructor(private readonly prisma: PrismaService) {}

  async health(merchantId: string, windowMinutes = 15) {
    const since = new Date(Date.now() - Math.min(Math.max(windowMinutes, 1), 60) * 60 * 1000);
    const providers = await this.prisma.provider.findMany({ where: { enabled: true }, orderBy: { name: 'asc' } });
    return Promise.all(providers.map(async (provider) => {
      const attempts = await this.prisma.paymentAttempt.findMany({ where: { providerId: provider.id, intent: { merchantId }, createdAt: { gte: since } }, select: { state: true } });
      const succeeded = attempts.filter((attempt) => attempt.state === AttemptState.SUCCEEDED).length;
      const failed = attempts.filter((attempt) => attempt.state === AttemptState.DECLINED).length;
      const unknown = attempts.filter((attempt) => attempt.state === AttemptState.UNKNOWN).length;
      return { provider: provider.name, window_minutes: Math.round((Date.now() - since.getTime()) / 60000), total: attempts.length, succeeded, failed, unknown, success_rate: attempts.length ? succeeded / attempts.length : null, status: unknown > 0 ? 'DEGRADED' : 'HEALTHY' };
    }));
  }
}
