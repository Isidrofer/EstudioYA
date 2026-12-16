import { Injectable } from '@nestjs/common';
import {
  BOOKING_CUTOFF_HOURS_BEFORE_START,
  classAmountCents,
  SLOT_GENERATION_HORIZON_DAYS,
  type AvailableSlotDto,
  type TeacherAvailabilityDto,
  type TeacherAvailabilityQuery,
} from '@estudioya/shared';
import { activeBookingWhere } from '../../common/active-bookings';
import { notFound } from '../../common/api-problem';
import { PrismaService } from '../../prisma/prisma.service';

const DAY_MS = 86_400_000;

/**
 * Horarios que un alumno puede reservar (`GET /teachers/:teacherId/availability`):
 * abiertos, con lugar libre (las reservas con el plazo de pago vencido no ocupan lugar) y que
 * empiezan después del corte de BR-06 (2 h antes).
 * Profesor no visible (BR-11): 404. Sin alias y titular cargados (BR-20): sin horarios.
 */
@Injectable()
export class AvailableSlotsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForTeacher(
    teacherId: string,
    query: TeacherAvailabilityQuery,
    now = new Date(),
  ): Promise<TeacherAvailabilityDto> {
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { id: teacherId, status: 'APPROVED', user: { status: 'ACTIVE' } },
      select: { paymentAlias: true, paymentHolderName: true },
    });
    if (!teacher) throw notFound('El profesor no existe.');

    const cutoff = new Date(now.getTime() + BOOKING_CUTOFF_HOURS_BEFORE_START * 3_600_000);
    const from = query.from ? new Date(query.from) : now;
    const to = query.to
      ? new Date(query.to)
      : new Date(now.getTime() + SLOT_GENERATION_HORIZON_DAYS * DAY_MS);
    const result: TeacherAvailabilityDto = {
      teacherId,
      from: from.toISOString(),
      to: to.toISOString(),
      slots: [],
    };
    if (!teacher.paymentAlias || !teacher.paymentHolderName) return result;

    const rows = await this.prisma.availabilitySlot.findMany({
      where: {
        teacherProfileId: teacherId,
        status: 'OPEN',
        startsAt: { gte: from > cutoff ? from : cutoff, lt: to },
        ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      },
      orderBy: { startsAt: 'asc' },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        subjectId: true,
        classType: true,
        priceCents: true,
        minStudents: true,
        maxStudents: true,
        subject: { select: { name: true } },
        _count: { select: { bookings: { where: activeBookingWhere(now) } } },
      },
    });

    result.slots = rows.flatMap((r): AvailableSlotDto[] => {
      const seatsLeft = r.maxStudents - r._count.bookings;
      if (seatsLeft <= 0) return [];
      const durationMinutes = Math.round((r.endsAt.getTime() - r.startsAt.getTime()) / 60_000);
      return [
        {
          id: r.id,
          startsAt: r.startsAt.toISOString(),
          endsAt: r.endsAt.toISOString(),
          durationMinutes,
          subjectId: r.subjectId,
          subjectName: r.subject.name,
          classType: r.classType,
          priceCents: r.priceCents,
          amountCents: classAmountCents(r.priceCents, durationMinutes),
          minStudents: r.minStudents,
          maxStudents: r.maxStudents,
          seatsLeft,
        },
      ];
    });
    return result;
  }
}
