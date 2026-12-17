import { Injectable, Logger } from '@nestjs/common';
import { BOOKING_CONFIRM_WINDOW_HOURS } from '@estudioya/shared';
import {
  activeBookingWhere,
  overduePendingWhere,
  teacherSlotsLockKey,
} from '../../common/active-bookings';
import { expireOverdueBookings } from '../../common/expire-bookings';
import { PrismaService } from '../../prisma/prisma.service';
import { SlotGenerationService } from '../availability/slot-generation.service';
import { groupBelowMinimum } from './booking-rules';

const HOUR = 3_600_000;
const BATCH = 500;
/** Cuánto antes de la clase se le recuerda al alumno (BE-06). */
export const CLASS_REMINDER_HOURS = 24;
const TEACHER_DID_NOT_CONFIRM = 'El profesor no confirmó el pago antes del inicio de la clase.';
const GROUP_BELOW_MINIMUM = 'La clase grupal no llegó al mínimo de alumnos 24 h antes del inicio.';

export interface BookingJobsResult {
  expired: number;
  reminded: number;
  cancelledUnconfirmed: number;
  cancelledGroups: number;
  classReminders: number;
}

/**
 * Trabajos periódicos de las reservas (BE-08). Los corre BookingJobsScheduler cada minuto.
 * Todos son idempotentes: cada cambio de estado lleva la condición en el UPDATE, así que dos
 * instancias de la API a la vez no duplican cambios ni eventos.
 *
 * 1. Vencer `PENDING_PAYMENT` con el plazo pasado → `EXPIRED` (BR-06).
 * 2. Recordar al profesor un pago informado hace 24 h sin confirmar (BR-12), una sola vez.
 * 3. Al inicio de la clase, cancelar las `PAYMENT_REPORTED` sin confirmar: `CANCELLED` por `SYSTEM`,
 *    con devolución; cuenta como cancelación del profesor (BR-12).
 * 4. 24 h antes, cancelar las grupales que no llegan a `minStudents` y cerrar el horario (BR-13).
 * 5. 24 h antes, recordar la clase confirmada al alumno (BE-06), una sola vez. Va después de 4 para
 *    no recordar una grupal que se acaba de cancelar.
 *
 * Los emails los manda BE-06 a partir de los eventos del outbox.
 */
@Injectable()
export class BookingJobsService {
  private readonly logger = new Logger(BookingJobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly slots: SlotGenerationService,
  ) {}

  async runAll(now = new Date()): Promise<BookingJobsResult> {
    return {
      expired: await this.expireOverdue(now),
      reminded: await this.remindUnconfirmed(now),
      cancelledUnconfirmed: await this.cancelUnconfirmedAtStart(now),
      cancelledGroups: await this.cancelGroupsBelowMinimum(now),
      classReminders: await this.remindUpcomingClasses(now),
    };
  }

  /** 1. BR-06. Después sincroniza a los profesores afectados (puede cerrar horarios fuera de la agenda). */
  async expireOverdue(now = new Date()): Promise<number> {
    const overdue = await this.prisma.booking.findMany({
      where: overduePendingWhere(now),
      select: { id: true },
      take: BATCH,
    });
    const expired = await expireOverdueBookings(
      this.prisma,
      overdue.map((b) => b.id),
      now,
    );
    await this.syncTeachersOfSlots(expired.map((b) => b.slotId));
    return expired.length;
  }

  /** 2. BR-12: recordatorio a las 24 h del aviso, si la clase todavía no empezó. */
  async remindUnconfirmed(now = new Date()): Promise<number> {
    // Avisó hace 24 h o más (BOOKING_CONFIRM_WINDOW_HOURS).
    const reportedBefore = new Date(now.getTime() - BOOKING_CONFIRM_WINDOW_HOURS * HOUR);
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        UPDATE bookings SET "confirmationReminderAt" = ${now}, "updatedAt" = ${now}
        WHERE status = 'PAYMENT_REPORTED' AND "confirmationReminderAt" IS NULL
          AND "paymentReportedAt" <= ${reportedBefore} AND "startsAt" > ${now}
        RETURNING id`;
      if (rows.length > 0) {
        await tx.outboxEvent.createMany({
          data: rows.map((r) => ({
            routingKey: 'booking.confirmation_reminder',
            payload: { bookingId: r.id },
          })),
        });
      }
      return rows.length;
    });
  }

  /**
   * 5. Recordatorio de la clase al alumno, cuando faltan 24 h o menos. Solo para las que ya estaban
   * confirmadas 24 h antes: si se confirmó más tarde, el email de confirmación ya hace de recordatorio.
   */
  async remindUpcomingClasses(now = new Date()): Promise<number> {
    const until = new Date(now.getTime() + CLASS_REMINDER_HOURS * HOUR);
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        UPDATE bookings SET "classReminderAt" = ${now}, "updatedAt" = ${now}
        WHERE status = 'CONFIRMED' AND "classReminderAt" IS NULL
          AND "startsAt" > ${now} AND "startsAt" <= ${until}
          AND "confirmedAt" <= "startsAt" - make_interval(hours => ${CLASS_REMINDER_HOURS})
        RETURNING id`;
      if (rows.length > 0) {
        await tx.outboxEvent.createMany({
          data: rows.map((r) => ({
            routingKey: 'booking.class_reminder',
            payload: { bookingId: r.id },
          })),
        });
      }
      return rows.length;
    });
  }

  /** 3. BR-12: llegó el inicio y el profesor no confirmó un pago informado. */
  async cancelUnconfirmedAtStart(now = new Date()): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        UPDATE bookings
        SET status = 'CANCELLED', "cancelledBy" = 'SYSTEM', "cancelledAt" = ${now},
            "cancelReason" = ${TEACHER_DID_NOT_CONFIRM}, "refundDue" = true, "updatedAt" = ${now}
        WHERE status = 'PAYMENT_REPORTED' AND "startsAt" <= ${now}
        RETURNING id`;
      if (rows.length > 0) {
        await tx.outboxEvent.createMany({
          data: rows.map((r) => ({
            routingKey: 'booking.cancelled',
            payload: {
              bookingId: r.id,
              cancelledBy: 'SYSTEM',
              refundDue: true,
              reason: 'teacher_did_not_confirm',
            },
          })),
        });
      }
      return rows.length;
    });
  }

  /** 4. BR-13: grupales por debajo del mínimo dentro de las 24 h previas. */
  async cancelGroupsBelowMinimum(now = new Date()): Promise<number> {
    const candidates = await this.prisma.availabilitySlot.findMany({
      where: {
        status: 'OPEN',
        classType: 'GROUP',
        minStudents: { gt: 1 },
        startsAt: { gt: now, lte: new Date(now.getTime() + 24 * HOUR) },
      },
      select: {
        id: true,
        teacherProfileId: true,
        _count: { select: { bookings: { where: activeBookingWhere(now) } } },
        minStudents: true,
        startsAt: true,
      },
      take: BATCH,
    });
    let cancelled = 0;
    for (const c of candidates) {
      if (
        !groupBelowMinimum({
          classType: 'GROUP',
          minStudents: c.minStudents,
          activeBookings: c._count.bookings,
          startsAt: c.startsAt,
          now,
        })
      ) {
        continue;
      }
      try {
        if (await this.cancelGroupSlot(c.id, c.teacherProfileId, now)) cancelled++;
      } catch (error) {
        this.logger.error(`No se pudo cancelar la grupal ${c.id}`, error as Error);
      }
    }
    return cancelled;
  }

  /** Cancela las reservas activas de la grupal (con devolución si había pago) y cierra el horario. */
  private async cancelGroupSlot(
    slotId: string,
    teacherProfileId: string,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // Mismo lock que reservar y sincronizar: nadie reserva mientras se cancela.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${teacherSlotsLockKey(teacherProfileId)}))`;
      const slot = await tx.availabilitySlot.findUnique({
        where: { id: slotId },
        select: {
          status: true,
          minStudents: true,
          startsAt: true,
          bookings: { where: activeBookingWhere(now), select: { id: true, status: true } },
        },
      });
      if (
        !slot ||
        slot.status !== 'OPEN' ||
        !groupBelowMinimum({
          classType: 'GROUP',
          minStudents: slot.minStudents,
          activeBookings: slot.bookings.length,
          startsAt: slot.startsAt,
          now,
        })
      ) {
        return false;
      }
      for (const b of slot.bookings) {
        const refundDue = b.status === 'PAYMENT_REPORTED' || b.status === 'CONFIRMED';
        const updated = await tx.booking.updateMany({
          where: { id: b.id, status: b.status },
          data: {
            status: 'CANCELLED',
            cancelledBy: 'SYSTEM',
            cancelledAt: now,
            cancelReason: GROUP_BELOW_MINIMUM,
            refundDue,
          },
        });
        if (updated.count === 1) {
          await tx.outboxEvent.create({
            data: {
              routingKey: 'booking.cancelled',
              payload: {
                bookingId: b.id,
                cancelledBy: 'SYSTEM',
                refundDue,
                reason: 'group_below_minimum',
              },
            },
          });
        }
      }
      // Las vencidas sin marcar no ocupan lugar: se vencen ahora para que no queden colgadas.
      const overdue = await tx.booking.findMany({
        where: { slotId, ...overduePendingWhere(now) },
        select: { id: true },
      });
      await expireOverdueBookings(
        tx,
        overdue.map((b) => b.id),
        now,
      );
      await tx.availabilitySlot.update({
        where: { id: slotId },
        data: { status: 'CANCELLED', blockRegeneration: true },
      });
      await tx.outboxEvent.create({
        data: { routingKey: 'slot.cancelled', payload: { slotId, reason: 'group_below_minimum' } },
      });
      return true;
    });
  }

  private async syncTeachersOfSlots(slotIds: string[]): Promise<void> {
    if (slotIds.length === 0) return;
    const teachers = await this.prisma.availabilitySlot.findMany({
      where: { id: { in: slotIds } },
      select: { teacherProfileId: true },
      distinct: ['teacherProfileId'],
    });
    for (const t of teachers) {
      try {
        await this.slots.syncTeacher(t.teacherProfileId);
      } catch (error) {
        this.logger.error(
          `No se pudo sincronizar al profesor ${t.teacherProfileId}`,
          error as Error,
        );
      }
    }
  }
}
