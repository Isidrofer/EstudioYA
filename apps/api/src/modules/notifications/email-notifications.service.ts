import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EventEnvelope } from '../../messaging/envelope';
import { RabbitMqService } from '../../messaging/rabbitmq.service';
import { QUEUES } from '../../messaging/topology';
import { PrismaService } from '../../prisma/prisma.service';
import type { RenderedEmail } from './email-layout';
import {
  bookingCancelledEmail,
  bookingConfirmedStudentEmail,
  bookingCreatedTeacherEmail,
  bookingExpiredStudentEmail,
  bookingRejectedStudentEmail,
  cancellationRecipients,
  classReminderStudentEmail,
  confirmationReminderTeacherEmail,
  paymentReportedTeacherEmail,
  refundDoneStudentEmail,
  supportTicketReceivedEmail,
  teacherApprovedEmail,
  teacherRejectedEmail,
  type BookingEmailData,
  type EmailLinks,
} from './email-templates';
import { MailerService } from './mailer.service';

/** Un evento más viejo que esto no manda email (ej. una cola que se juntó mientras no había SMTP). */
export const MAX_EVENT_AGE_HOURS = 72;
/** Cuánto se guarda el registro de emails enviados. */
const DELIVERY_RETENTION_DAYS = 90;
const CLEANUP_EVERY_MS = 6 * 60 * 60_000;

interface Recipient {
  userId: string | null;
  email: string;
  active: boolean;
}

interface LoadedBooking {
  data: BookingEmailData;
  teacherProfileId: string;
  student: Recipient;
  teacher: Recipient;
}

/** Si un evento ya no amerita email por viejo. Los que llegan con reintentos nunca pasan de ~45 min. */
export function isTooOld(occurredAt: string, now: Date): boolean {
  return now.getTime() - Date.parse(occurredAt) > MAX_EVENT_AGE_HOURS * 60 * 60_000;
}

/**
 * Consumer de la cola `notifications.email` (BE-06): por cada evento lee el estado actual de la base
 * (los eventos llevan IDs, no datos) y manda los emails que corresponden.
 *
 * | Evento                          | Email a                                               |
 * |---------------------------------|-------------------------------------------------------|
 * | `teacher.approved` / `rejected` | El profesor                                           |
 * | `booking.created`               | El profesor (nueva reserva, esperando el pago)        |
 * | `booking.payment_reported`      | El profesor (confirmá el pago)                        |
 * | `booking.confirmation_reminder` | El profesor (pasaron 24 h sin confirmar, BR-12)       |
 * | `booking.confirmed`             | El alumno                                             |
 * | `booking.rejected`              | El alumno, con el motivo                              |
 * | `booking.cancelled`             | La otra parte; si canceló el sistema o soporte, los dos |
 * | `booking.expired`               | El alumno                                             |
 * | `booking.refund_done`           | El alumno                                             |
 * | `booking.class_reminder`        | El alumno, 24 h antes                                 |
 * | `support.ticket.created`        | Quien escribió (acuse de recibo)                      |
 *
 * Cada email se registra en `email_deliveries` (evento + plantilla): si un evento se reintenta
 * porque falló un segundo email, el primero no se repite. No se manda a usuarios suspendidos o
 * borrados, ni por eventos de hace más de 72 h.
 */
@Injectable()
export class EmailNotificationsService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(EmailNotificationsService.name);
  private cleanupTimer: NodeJS.Timeout | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: MailerService,
    private readonly rabbit: RabbitMqService,
    private readonly config: ConfigService,
  ) {}

  private get links(): EmailLinks {
    return {
      web: (this.config.get<string>('WEB_URL') || 'http://localhost:3000').replace(/\/$/, ''),
    };
  }

  onModuleInit(): void {
    if (!this.mailer.configured) {
      this.logger.warn('Sin SMTP_HOST: no se mandan emails y los eventos esperan en la cola');
      return;
    }
    this.rabbit.consume(QUEUES.notificationsEmail.name, (event) => this.handle(event));
    this.cleanupTimer = setInterval(() => void this.cleanup(), CLEANUP_EVERY_MS);
    this.cleanupTimer.unref();
  }

  onApplicationShutdown(): void {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  /** Procesa un evento. Si falla, `RabbitMqService` lo reintenta (y los emails ya enviados no se repiten). */
  async handle(event: EventEnvelope, now = new Date()): Promise<void> {
    if (isTooOld(event.occurredAt, now)) {
      this.logger.warn(
        `${event.type} (${event.eventId}) es de hace más de ${MAX_EVENT_AGE_HOURS} h: no se manda email`,
      );
      return;
    }
    const p = event.payload;
    const str = (key: string) => (typeof p[key] === 'string' ? (p[key] as string) : null);

    switch (event.type) {
      case 'teacher.approved':
      case 'teacher.rejected':
        return this.onTeacherReviewed(event, str('teacherProfileId'));
      case 'support.ticket.created':
        return this.onSupportTicket(event, str('ticketId'));
      case 'booking.created':
      case 'booking.payment_reported':
      case 'booking.confirmation_reminder':
      case 'booking.confirmed':
      case 'booking.rejected':
      case 'booking.cancelled':
      case 'booking.expired':
      case 'booking.refund_done':
      case 'booking.class_reminder':
        return this.onBooking(event, str('bookingId'), now);
      default:
        // Un evento que esta cola recibe pero que todavía no tiene email: se descarta.
        this.logger.debug(`Sin email para ${event.type}`);
    }
  }

  // ───────────── Por tipo de evento ─────────────

  private async onTeacherReviewed(event: EventEnvelope, profileId: string | null): Promise<void> {
    if (!profileId) return this.skip(event, 'sin teacherProfileId');
    const profile = await this.prisma.teacherProfile.findUnique({
      where: { id: profileId },
      select: {
        status: true,
        rejectionReason: true,
        user: { select: { id: true, email: true, firstName: true, status: true } },
      },
    });
    if (!profile) return this.skip(event, 'el perfil ya no existe');
    const to = {
      userId: profile.user.id,
      email: profile.user.email,
      active: profile.user.status === 'ACTIVE',
    };
    if (event.type === 'teacher.approved') {
      await this.deliver(
        event,
        'teacher.approved',
        to,
        teacherApprovedEmail(profile.user, this.links),
      );
    } else {
      await this.deliver(
        event,
        'teacher.rejected',
        to,
        teacherRejectedEmail(profile.user, profile.rejectionReason, this.links),
      );
    }
  }

  private async onSupportTicket(event: EventEnvelope, ticketId: string | null): Promise<void> {
    if (!ticketId) return this.skip(event, 'sin ticketId');
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        email: true,
        subject: true,
        user: { select: { firstName: true, status: true } },
      },
    });
    if (!ticket) return this.skip(event, 'el ticket ya no existe');
    await this.deliver(
      event,
      'support.ticket.created',
      {
        userId: null,
        email: ticket.email,
        active: ticket.user ? ticket.user.status === 'ACTIVE' : true,
      },
      supportTicketReceivedEmail({
        id: ticket.id,
        subject: ticket.subject,
        name: ticket.user?.firstName ?? null,
      }),
    );
  }

  private async onBooking(
    event: EventEnvelope,
    bookingId: string | null,
    now: Date,
  ): Promise<void> {
    if (!bookingId) return this.skip(event, 'sin bookingId');
    const loaded = await this.loadBooking(bookingId);
    if (!loaded) return this.skip(event, 'la reserva ya no existe');
    const { data: b, student, teacher } = loaded;
    const links = this.links;
    const status = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { status: true },
    });

    switch (event.type) {
      case 'booking.created':
        return this.deliver(
          event,
          'booking.created.teacher',
          teacher,
          bookingCreatedTeacherEmail(b, links),
        );
      case 'booking.payment_reported':
        return this.deliver(
          event,
          'booking.payment_reported.teacher',
          teacher,
          paymentReportedTeacherEmail(b, links),
        );
      case 'booking.confirmation_reminder':
        // Si ya confirmó, rechazó o se canceló mientras tanto, el recordatorio no tiene sentido.
        if (status?.status !== 'PAYMENT_REPORTED')
          return this.skip(event, 'ya no espera la confirmación');
        return this.deliver(
          event,
          'booking.confirmation_reminder.teacher',
          teacher,
          confirmationReminderTeacherEmail(b, links),
        );
      case 'booking.confirmed':
        return this.deliver(
          event,
          'booking.confirmed.student',
          student,
          bookingConfirmedStudentEmail(b, links),
        );
      case 'booking.rejected':
        return this.deliver(
          event,
          'booking.rejected.student',
          student,
          bookingRejectedStudentEmail(b, links),
        );
      case 'booking.expired':
        return this.deliver(
          event,
          'booking.expired.student',
          student,
          bookingExpiredStudentEmail(b, loaded.teacherProfileId, links),
        );
      case 'booking.refund_done':
        return this.deliver(
          event,
          'booking.refund_done.student',
          student,
          refundDoneStudentEmail(b, links),
        );
      case 'booking.class_reminder':
        if (status?.status !== 'CONFIRMED' || b.startsAt <= now) {
          return this.skip(event, 'la clase ya no está confirmada o ya empezó');
        }
        return this.deliver(
          event,
          'booking.class_reminder.student',
          student,
          classReminderStudentEmail(b, links),
        );
      case 'booking.cancelled':
        for (const to of cancellationRecipients(b.cancelledBy)) {
          await this.deliver(
            event,
            `booking.cancelled.${to}`,
            to === 'student' ? student : teacher,
            bookingCancelledEmail(b, to, links),
          );
        }
        return;
    }
  }

  private async loadBooking(id: string): Promise<LoadedBooking | null> {
    const row = await this.prisma.booking.findUnique({
      where: { id },
      select: {
        id: true,
        startsAt: true,
        amountCents: true,
        paymentDueAt: true,
        paymentReceiptKey: true,
        rejectionReason: true,
        cancelledBy: true,
        cancelReason: true,
        refundDue: true,
        student: {
          select: { id: true, email: true, firstName: true, lastName: true, status: true },
        },
        slot: {
          select: {
            classType: true,
            subject: { select: { name: true } },
            teacher: {
              select: {
                id: true,
                user: {
                  select: { id: true, email: true, firstName: true, lastName: true, status: true },
                },
              },
            },
          },
        },
      },
    });
    if (!row) return null;
    const t = row.slot.teacher.user;
    return {
      teacherProfileId: row.slot.teacher.id,
      student: {
        userId: row.student.id,
        email: row.student.email,
        active: row.student.status === 'ACTIVE',
      },
      teacher: { userId: t.id, email: t.email, active: t.status === 'ACTIVE' },
      data: {
        bookingId: row.id,
        student: { firstName: row.student.firstName, lastName: row.student.lastName },
        teacher: { firstName: t.firstName, lastName: t.lastName },
        subjectName: row.slot.subject.name,
        classType: row.slot.classType,
        startsAt: row.startsAt,
        amountCents: row.amountCents,
        paymentDueAt: row.paymentDueAt,
        hasPaymentProof: row.paymentReceiptKey !== null,
        rejectionReason: row.rejectionReason,
        cancelledBy: row.cancelledBy,
        cancelReason: row.cancelReason,
        refundDue: row.refundDue,
      },
    };
  }

  // ───────────── Envío ─────────────

  /** Manda el email salvo que ya se haya mandado para este evento o el destinatario no esté activo. */
  private async deliver(
    event: EventEnvelope,
    template: string,
    to: Recipient,
    email: RenderedEmail,
  ): Promise<void> {
    if (!to.active) return this.skip(event, `${template}: el destinatario no está activo`);
    const sent = await this.prisma.emailDelivery.findUnique({
      where: { eventId_template: { eventId: event.eventId, template } },
      select: { eventId: true },
    });
    if (sent) return;
    await this.mailer.send(to.email, email);
    await this.prisma.emailDelivery.createMany({
      data: [{ eventId: event.eventId, template, recipient: to.email }],
      skipDuplicates: true,
    });
  }

  private skip(event: EventEnvelope, why: string): void {
    this.logger.log(`Sin email para ${event.type} (${event.eventId}): ${why}`);
  }

  private async cleanup(): Promise<void> {
    try {
      const before = new Date(Date.now() - DELIVERY_RETENTION_DAYS * 24 * 60 * 60_000);
      await this.prisma.emailDelivery.deleteMany({ where: { sentAt: { lt: before } } });
    } catch (error) {
      this.logger.warn(`No se pudo limpiar email_deliveries: ${(error as Error).message}`);
    }
  }
}
