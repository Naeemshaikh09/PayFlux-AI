import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { ApiKeyGuard } from './api-key.guard';
import { AuthService } from './auth.service';

@Module({ providers: [PrismaService, AuthService, ApiKeyGuard], exports: [AuthService, ApiKeyGuard] })
export class AuthModule {}
