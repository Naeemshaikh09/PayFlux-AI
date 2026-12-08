import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class OutboxPublisher {
  constructor(private readonly prisma: PrismaService) {}

  async publishOnce() {
    const event = await this.prisma.outbox.findFirst({ where: { publishedAt: null, availableAt: { lte: new Date() } }, orderBy: { createdAt: 'asc' } });
    if (!event) return null;
    const sink = process.env.OUTBOX_SINK_URL;
    if (!sink) return { id: event.id, status: 'pending_sink_configuration' };

    const response = await fetch(sink, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-payflux-event-id': event.id },
      body: JSON.stringify({ id: event.id, aggregate_id: event.aggregateId, type: event.eventType, payload: event.payload }),
      signal: AbortSignal.timeout(Number(process.env.OUTBOX_TIMEOUT_MS ?? 3000)),
    });
    if (!response.ok) {
      await this.prisma.outbox.update({ where: { id: event.id }, data: { attempts: { increment: 1 }, availableAt: new Date(Date.now() + 5000) } });
      return { id: event.id, status: 'retry_scheduled' };
    }
    const marked = await this.prisma.outbox.updateMany({ where: { id: event.id, publishedAt: null }, data: { publishedAt: new Date(), attempts: { increment: 1 } } });
    return { id: event.id, status: marked.count === 1 ? 'published' : 'already_published' };
  }
}
