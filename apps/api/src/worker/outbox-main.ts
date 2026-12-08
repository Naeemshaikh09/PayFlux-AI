import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';
import { OutboxPublisher } from './outbox-publisher';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  const result = await app.get(OutboxPublisher).publishOnce();
  console.log(result ? `Outbox ${result.id}: ${result.status}` : 'No unpublished outbox events');
  await app.close();
}

void bootstrap();
