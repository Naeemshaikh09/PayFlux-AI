import { BadRequestException, Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiKeyGuard, AuthenticatedRequest } from '../auth/api-key.guard';
import { PrismaService } from '../prisma.service';

const incidentStatuses = ['OPEN', 'ACKNOWLEDGED', 'CLOSED'] as const;
type IncidentStatus = (typeof incidentStatuses)[number];

@Controller('incidents')
@UseGuards(ApiKeyGuard)
export class IncidentsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Req() request: AuthenticatedRequest, @Query('status') status?: string) {
    if (status && !incidentStatuses.includes(status as IncidentStatus)) {
      throw new BadRequestException('Invalid incident status');
    }
    const incidents = await this.prisma.incident.findMany({
      where: { merchantId: request.merchantId as string, ...(status ? { status: status as IncidentStatus } : {}) },
      orderBy: { openedAt: 'desc' },
      take: 100,
      select: { id: true, providerId: true, severity: true, status: true, summary: true, evidence: true, openedAt: true },
    });
    return incidents.map((incident) => ({ ...incident, created_at: incident.openedAt.toISOString() }));
  }
}
