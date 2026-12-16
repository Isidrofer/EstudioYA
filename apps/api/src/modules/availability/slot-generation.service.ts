import { Injectable, Logger } from '@nestjs/common';
import { ACTIVE_BOOKING_STATUSES, SLOT_GENERATION_HORIZON_DAYS } from '@estudioya/shared';
import { teacherSlotsLockKey } from '../../common/active-bookings';
import { AR_TIME_ZONE } from '../../common/time-zone';
import { PrismaService } from '../../prisma/prisma.service';
import {
  diffAgendaSlots,
  planAgendaSlots,
  type ExistingSlot,
  type PriceList,
} from './slot-planner';

export interface SlotSyncResult {
  teacherProfileId: string;
  created: number;
  updated: number;
  removed: number;
  cancelled: number;
  /** Horarios que ya no están en la agenda pero se dejaron porque tienen reservas activas. */
  keptWithBookings: number;
  /** Clases de la agenda que no se crearon porque se pisan con un horario que se dejó. */
  skipped: number;
}

/**
 * Genera y sincroniza los horarios reservables (`availability_slots`) a partir de la agenda semanal
 * (BE-02). Se ejecuta al guardar la agenda y todos los días (SlotGenerationScheduler).
 *
 * - Horizonte: desde ahora hasta `SLOT_GENERATION_HORIZON_DAYS` días (hora de Argentina).
 * - Solo toca horarios con `fromWeeklyAgenda = true`, abiertos y a futuro.
 * - Nunca toca precio ni cupos de un horario con reservas activas, ni lo borra: si ya no está en la
 *   agenda, queda hasta que el profesor lo cancele (BE-04, con devolución según BR-13).
 * - Profesores no aprobados: no se les generan horarios nuevos (la consulta pública tampoco los muestra).
 * - Horarios con `blockRegeneration` (cerrados a propósito, BE-08) no se vuelven a generar.
 */
@Injectable()
export class SlotGenerationService {
  private readonly logger = new Logger(SlotGenerationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Sincroniza los horarios de un profesor. Idempotente: correrlo dos veces seguidas no cambia nada. */
  async syncTeacher(teacherProfileId: string, now = new Date()): Promise<SlotSyncResult> {
    return this.prisma.$transaction(
      async (tx) => {
        // Un lock por profesor: la agenda guardada, el job diario y las reservas (BE-04) no se pisan.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${teacherSlotsLockKey(teacherProfileId)}))`;

        const profile = await tx.teacherProfile.findUnique({
          where: { id: teacherProfileId },
          select: {
            status: true,
            user: { select: { status: true } },
            subjects: {
              select: { subjectId: true, individualPriceCents: true, groupPriceCents: true },
            },
            weeklyAvailability: {
              select: {
                weekday: true,
                startMinute: true,
                endMinute: true,
                subjectId: true,
                classType: true,
                classDurationMinutes: true,
                minStudents: true,
                maxStudents: true,
                meetingUrl: true,
              },
            },
          },
        });
        const empty = {
          teacherProfileId,
          created: 0,
          updated: 0,
          removed: 0,
          cancelled: 0,
          keptWithBookings: 0,
          skipped: 0,
        };
        if (!profile || profile.status !== 'APPROVED' || profile.user.status !== 'ACTIVE')
          return empty;

        const prices: PriceList = new Map(profile.subjects.map((s) => [s.subjectId, s]));
        const planned = planAgendaSlots(profile.weeklyAvailability, prices, {
          now,
          days: SLOT_GENERATION_HORIZON_DAYS,
          timeZone: AR_TIME_ZONE,
        });

        const future = await tx.availabilitySlot.findMany({
          where: { teacherProfileId, status: 'OPEN', startsAt: { gt: now } },
          select: {
            id: true,
            fromWeeklyAgenda: true,
            subjectId: true,
            classType: true,
            startsAt: true,
            endsAt: true,
            priceCents: true,
            minStudents: true,
            maxStudents: true,
            meetingUrl: true,
            bookings: { select: { status: true } },
          },
        });
        const active = new Set<string>(ACTIVE_BOOKING_STATUSES);
        const existing: ExistingSlot[] = future
          .filter((s) => s.fromWeeklyAgenda)
          .map(({ bookings, fromWeeklyAgenda: _f, ...s }) => ({
            ...s,
            meetingUrl: s.meetingUrl ?? '',
            activeBookings: bookings.filter((b) => active.has(b.status)).length,
            totalBookings: bookings.length,
          }));
        const manual = future.filter((s) => !s.fromWeeklyAgenda);
        // Horarios cerrados a propósito (BR-13, BE-08): no se vuelve a generar una clase encima.
        const closed = await tx.availabilitySlot.findMany({
          where: { teacherProfileId, blockRegeneration: true, startsAt: { gt: now } },
          select: { startsAt: true, endsAt: true },
        });

        const diff = diffAgendaSlots(existing, planned, [...manual, ...closed]);

        if (diff.remove.length > 0) {
          await tx.availabilitySlot.deleteMany({ where: { id: { in: diff.remove } } });
        }
        if (diff.cancel.length > 0) {
          await tx.availabilitySlot.updateMany({
            where: { id: { in: diff.cancel } },
            data: { status: 'CANCELLED' },
          });
        }
        for (const u of diff.update) {
          await tx.availabilitySlot.update({ where: { id: u.id }, data: u.data });
        }
        if (diff.create.length > 0) {
          await tx.availabilitySlot.createMany({
            data: diff.create.map((p) => ({ ...p, teacherProfileId, fromWeeklyAgenda: true })),
          });
        }

        return {
          teacherProfileId,
          created: diff.create.length,
          updated: diff.update.length,
          removed: diff.remove.length,
          cancelled: diff.cancel.length,
          keptWithBookings: diff.keptWithBookings.length,
          skipped: diff.skipped.length,
        };
      },
      { timeout: 30_000 },
    );
  }

  /**
   * Sincroniza a todos los profesores aprobados con agenda o con horarios generados a futuro.
   * Un error con un profesor no frena a los demás.
   */
  async syncAll(
    now = new Date(),
  ): Promise<{ teachers: number; failed: number; created: number; removed: number }> {
    const teachers = await this.prisma.teacherProfile.findMany({
      where: {
        status: 'APPROVED',
        user: { status: 'ACTIVE' },
        OR: [
          { weeklyAvailability: { some: {} } },
          { slots: { some: { fromWeeklyAgenda: true, status: 'OPEN', startsAt: { gt: now } } } },
        ],
      },
      select: { id: true },
    });
    let failed = 0;
    let created = 0;
    let removed = 0;
    for (const t of teachers) {
      try {
        const r = await this.syncTeacher(t.id, now);
        created += r.created;
        removed += r.removed + r.cancelled;
      } catch (error) {
        failed++;
        this.logger.error(
          `No se pudieron generar los horarios del profesor ${t.id}`,
          error as Error,
        );
      }
    }
    return { teachers: teachers.length, failed, created, removed };
  }
}
