import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiKeyGuard, AuthenticatedRequest } from '../auth/api-key.guard';
import { ProvidersService } from './providers.service';

@Controller('providers')
@UseGuards(ApiKeyGuard)
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  @Get('health')
  health(@Query('window_minutes') windowMinutes: string | undefined, @Req() request: AuthenticatedRequest) {
    return this.providers.health(request.merchantId as string, Number(windowMinutes ?? 15));
  }
}
