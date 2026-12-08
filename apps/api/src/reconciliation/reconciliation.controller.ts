import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiKeyGuard, AuthenticatedRequest } from '../auth/api-key.guard';
import { StartReconciliationDto } from './reconciliation.dto';
import { ReconciliationService } from './reconciliation.service';

@Controller('reconciliation')
@UseGuards(ApiKeyGuard)
export class ReconciliationController {
  constructor(private readonly reconciliation: ReconciliationService) {}

  @Post('runs')
  async start(@Body() body: StartReconciliationDto, @Req() request: AuthenticatedRequest) {
    return this.reconciliation.start(request.merchantId as string, body.provider, body.period_start, body.period_end);
  }

  @Get('runs/:id')
  async get(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.reconciliation.get(id, request.merchantId as string);
  }
}
