import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiKeyGuard, AuthenticatedRequest } from '../auth/api-key.guard';
import { CreateProposalDto } from './proposal.dto';
import { ProposalService } from './proposal.service';

@Controller('proposals')
@UseGuards(ApiKeyGuard)
export class ProposalController {
  constructor(private readonly proposals: ProposalService) {}

  @Post()
  create(@Body() body: CreateProposalDto, @Req() request: AuthenticatedRequest, @Headers('x-actor-id') actorId?: string) {
    return this.proposals.create(request.merchantId as string, actorId ?? request.merchantId as string, body);
  }

  @Get(':id')
  get(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.proposals.get(request.merchantId as string, id);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string, @Req() request: AuthenticatedRequest, @Headers('x-actor-id') actorId: string, @Headers('x-actor-role') role: string) {
    return this.proposals.approve(request.merchantId as string, id, actorId ?? '', role ?? '');
  }

  @Post(':id/execute')
  execute(@Param('id') id: string, @Req() request: AuthenticatedRequest, @Headers('x-actor-id') actorId: string, @Headers('x-actor-role') role: string) {
    return this.proposals.execute(request.merchantId as string, id, actorId ?? '', role ?? '');
  }
}
