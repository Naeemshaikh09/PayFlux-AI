import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { PaymentWorker } from './payment-worker';
import { LedgerService } from '../ledger/ledger.service';
import { OutboxPublisher } from './outbox-publisher';
import { RoutingService } from '../routing/routing.service';

@Module({
  providers: [PrismaService, LedgerService, PaymentWorker, OutboxPublisher, RoutingService],
  exports: [PaymentWorker],
})
export class WorkerModule {}
