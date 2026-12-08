import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiKeyGuard, AuthenticatedRequest } from '../auth/api-key.guard';
import { StartAgentRunDto } from './agent.dto';
import { AgentService } from './agent.service';

@Controller('agent/runs')
@UseGuards(ApiKeyGuard)
export class AgentController {
  constructor(private readonly agent: AgentService) {}

  @Post()
  async start(@Body() body: StartAgentRunDto, @Req() request: AuthenticatedRequest) {
    return this.agent.start(request.merchantId as string, body.provider);
  }

  @Get(':id')
  async get(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.agent.get(id, request.merchantId as string);
  }
}
