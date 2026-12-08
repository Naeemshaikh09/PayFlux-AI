import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';
import { PaymentWorker } from './payment-worker';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  const recovered = await app.get(PaymentWorker).recoverUnknown();
  console.log(`Recovered ${recovered.length} unknown payment attempt(s)`);
  await app.close();
}

void bootstrap();
