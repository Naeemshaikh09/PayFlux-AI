import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';
import { PaymentWorker } from './payment-worker';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  const worker = app.get(PaymentWorker);
  await worker.recoverUnknown();
  const result = await worker.executeNext();
  console.log(result ? `Resolved attempt ${result.attemptId} as ${result.outcome}` : 'No payment intents to claim');
  await app.close();
}

void bootstrap();
