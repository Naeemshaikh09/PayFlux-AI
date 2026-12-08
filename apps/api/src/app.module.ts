import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { PrismaService } from './prisma.service';
import { PaymentsController } from './payments/payments.controller';
import { PaymentsService } from './payments/payments.service';
import { WebhooksController } from './webhooks/webhooks.controller';
import { WebhooksService } from './webhooks/webhooks.service';
import { LedgerService } from './ledger/ledger.service';
import { ReconciliationController } from './reconciliation/reconciliation.controller';
import { ReconciliationService } from './reconciliation/reconciliation.service';
import { AuthModule } from './auth/auth.module';
import { AgentController } from './agent/agent.controller';
import { AgentService } from './agent/agent.service';
import { ProvidersController } from './providers/providers.controller';
import { ProvidersService } from './providers/providers.service';
import { RoutingService } from './routing/routing.service';
import { MetricsController } from './observability/metrics.controller';
import { MetricsService } from './observability/metrics.service';
import { ProposalController } from './proposals/proposal.controller';
import { ProposalService } from './proposals/proposal.service';
import { IncidentsController } from './incidents/incidents.controller';
import { SimulatorController } from './simulator/simulator.controller';

@Module({
  imports: [AuthModule],
  controllers: [HealthController, PaymentsController, WebhooksController, ReconciliationController, AgentController, IncidentsController, ProvidersController, MetricsController, ProposalController, SimulatorController],
  providers: [PrismaService, PaymentsService, WebhooksService, LedgerService, ReconciliationService, AgentService, ProvidersService, RoutingService, MetricsService, ProposalService],
})
export class AppModule {}
