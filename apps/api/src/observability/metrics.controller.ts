import { Controller, ForbiddenException, Get, Header, Req, UseGuards } from '@nestjs/common';
import { ApiKeyGuard, AuthenticatedRequest } from '../auth/api-key.guard';
import { MetricsService } from './metrics.service';

@Controller('metrics')
@UseGuards(ApiKeyGuard)
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  @Header('content-type', 'text/plain; version=0.0.4; charset=utf-8')
  render(@Req() request: AuthenticatedRequest) {
    if (request.headers['x-actor-role'] !== 'ADMIN') throw new ForbiddenException('Admin role required');
    return this.metrics.render();
  }
}
