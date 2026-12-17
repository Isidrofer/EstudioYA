import { Global, Module } from '@nestjs/common';
import { OutboxPublisher } from './outbox-publisher';
import { RabbitMqService } from './rabbitmq.service';

/**
 * Mensajería con RabbitMQ (BE-05): conexión, topología, publicador del outbox y consumers.
 * Global: cualquier módulo puede inyectar `RabbitMqService` para registrar un consumer.
 * Los módulos de negocio no publican directo: escriben en `outbox_events` dentro de su transacción.
 */
@Global()
@Module({
  providers: [RabbitMqService, OutboxPublisher],
  exports: [RabbitMqService, OutboxPublisher],
})
export class MessagingModule {}
