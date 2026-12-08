import { Controller, Headers, Param, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { WebhooksService } from './webhooks.service';

type RawRequest = Request & { rawBody?: Buffer };

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post(':provider')
  async receive(@Param('provider') provider: string, @Headers('x-sim-timestamp') timestamp: string, @Headers('x-sim-signature') signature: string, @Req() request: RawRequest) {
    return this.webhooks.ingest(provider, request.rawBody ?? Buffer.from(JSON.stringify(request.body)), timestamp, signature);
  }
}
