import { Controller, Get } from '@nestjs/common';
import { OutboxPublisher } from '../messaging/outbox-publisher';
import { RabbitMqService, type MessagingStatus } from '../messaging/rabbitmq.service';

export interface HealthDto {
  status: 'ok';
  service: string;
  time: string;
  /** Estado de la conexión con RabbitMQ (BE-05). La API sigue respondiendo aunque esté caída. */
  messaging: MessagingStatus;
  /** Eventos del outbox que todavía no se publicaron. Si crece sin parar, RabbitMQ no está andando. */
  outboxPending: number;
}

@Controller('health')
export class HealthController {
  constructor(
    private readonly rabbit: RabbitMqService,
    private readonly outbox: OutboxPublisher,
  ) {}

  @Get()
  async check(): Promise<HealthDto> {
    return {
      status: 'ok',
      service: 'estudioya-api',
      time: new Date().toISOString(),
      messaging: this.rabbit.status,
      outboxPending: await this.outbox.pendingCount(),
    };
  }
}
