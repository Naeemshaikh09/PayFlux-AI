import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma.service';

export const DEMO_MERCHANT_ID = '00000000-0000-0000-0000-000000000001';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async merchantIdFromApiKey(apiKey?: string) {
    if (!apiKey) {
      if (process.env.NODE_ENV === 'development') return DEMO_MERCHANT_ID;
      throw new UnauthorizedException('API key is required');
    }
    const keyHash = createHash('sha256').update(apiKey).digest('hex');
    const key = await this.prisma.apiKey.findUnique({ where: { keyHash }, select: { merchantId: true, revokedAt: true, merchant: { select: { status: true } } } });
    if (!key || key.revokedAt || key.merchant.status !== 'ACTIVE') throw new UnauthorizedException('Invalid API key');
    return key.merchantId;
  }
}
