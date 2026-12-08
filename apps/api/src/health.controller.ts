import { Controller, Get } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getHealth() {
    let database: 'ok' | 'unavailable' = 'ok';
    try { await this.prisma.$queryRaw`SELECT 1`; } catch { database = 'unavailable'; }
    return {
      status: database === 'ok' ? 'ok' : 'degraded',
      service: 'api',
      simulated: true,
      dependencies: { database },
      timestamp: new Date().toISOString(),
    };
  }
}
