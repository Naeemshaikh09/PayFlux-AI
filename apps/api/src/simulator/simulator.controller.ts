import { BadRequestException, Controller, ForbiddenException, Post, Req, UseGuards } from '@nestjs/common';
import { ApiKeyGuard, AuthenticatedRequest } from '../auth/api-key.guard';

const scenarios = ['healthy', 'slow', 'decline', 'timeout_before', 'timeout_after', 'outage'] as const;

@Controller('simulator')
@UseGuards(ApiKeyGuard)
export class SimulatorController {
  @Post('scenarios')
  async setScenario(@Req() request: AuthenticatedRequest) {
    if (request.headers['x-actor-role'] !== 'ADMIN') throw new ForbiddenException('Admin role required');
    const scenario = request.body?.scenario;
    if (typeof scenario !== 'string' || !scenarios.includes(scenario as (typeof scenarios)[number])) {
      throw new BadRequestException({ message: 'Invalid simulator scenario', supported: scenarios });
    }
    const response = await fetch(`${process.env.SIMULATOR_URL ?? 'http://localhost:4100'}/v1/scenario`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scenario }) });
    const data = await response.json();
    if (!response.ok) throw new BadRequestException(data);
    return data;
  }
}
