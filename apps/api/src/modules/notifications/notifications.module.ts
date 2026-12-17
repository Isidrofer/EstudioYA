import { Module } from '@nestjs/common';
import { EmailNotificationsService } from './email-notifications.service';
import { MailerService } from './mailer.service';

/**
 * Notificaciones (BE-06): emails transaccionales a partir de los eventos de la cola
 * `notifications.email` (BE-05). `RabbitMqService` llega por `MessagingModule`, que es global.
 */
@Module({
  providers: [MailerService, EmailNotificationsService],
  exports: [MailerService],
})
export class NotificationsModule {}
