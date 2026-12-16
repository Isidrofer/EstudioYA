import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  minutesToTime,
  timeToMinutes,
  WEEKDAY_LABELS,
  type ClassDurationMinutes,
  type Weekday,
  type WeeklyAvailabilityBlockDto,
  type WeeklyAvailabilityBlockInput,
  type WeeklyAvailabilityDto,
  type WeeklyAvailabilityInput,
} from '@estudioya/shared';
import { ApiProblem, conflict, notFound } from '../../common/api-problem';
import { PrismaService } from '../../prisma/prisma.service';
import { TeacherProfileService, type OwnProfile } from '../teachers/teacher-profile.service';
import { SlotGenerationService } from './slot-generation.service';

const blockSelect = {
  id: true,
  weekday: true,
  startMinute: true,
  endMinute: true,
  subjectId: true,
  classType: true,
  classDurationMinutes: true,
  minStudents: true,
  maxStudents: true,
  meetingUrl: true,
  subject: { select: { name: true } },
} satisfies Prisma.WeeklyAvailabilitySelect;

type BlockRow = Prisma.WeeklyAvailabilityGetPayload<{ select: typeof blockSelect }>;
type FieldError = { field: string; message: string };

/**
 * Agenda semanal del profesor (BE-01, D-07): la "semana tipo". Cada cambio sincroniza al momento
 * los horarios reservables de las próximas 4 semanas (SlotGenerationService, BE-02).
 * Las reglas de cada bloque (horas, duración, cupos, link) están en `weeklyAvailabilityBlockSchema`;
 * acá se valida lo que depende de la base: que dicte la materia, que tenga precio para ese tipo de
 * clase y que el bloque no se pise con otro del mismo día.
 */
@Injectable()
export class WeeklyAvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: TeacherProfileService,
    private readonly slots: SlotGenerationService,
  ) {}

  async getMine(userId: string): Promise<WeeklyAvailabilityDto> {
    const profile = await this.profiles.requireProfile(userId, 'read');
    return this.load(profile.id);
  }

  async create(
    userId: string,
    input: WeeklyAvailabilityBlockInput,
  ): Promise<WeeklyAvailabilityBlockDto> {
    const profile = await this.profiles.requireProfile(userId, 'write');
    this.assertOffered(profile, [input]);
    await this.assertNoOverlap(profile.id, input);
    const row = await this.guardOverlap(() =>
      this.prisma.weeklyAvailability.create({
        data: { teacherProfileId: profile.id, ...toData(input) },
        select: blockSelect,
      }),
    );
    await this.slots.syncTeacher(profile.id); // BE-02: los horarios reservables siguen a la agenda
    return toDto(row);
  }

  async update(
    userId: string,
    blockId: string,
    input: WeeklyAvailabilityBlockInput,
  ): Promise<WeeklyAvailabilityBlockDto> {
    const profile = await this.profiles.requireProfile(userId, 'write');
    await this.findOwn(profile.id, blockId);
    this.assertOffered(profile, [input]);
    await this.assertNoOverlap(profile.id, input, blockId);
    const row = await this.guardOverlap(() =>
      this.prisma.weeklyAvailability.update({
        where: { id: blockId },
        data: toData(input),
        select: blockSelect,
      }),
    );
    await this.slots.syncTeacher(profile.id); // BE-02: los horarios reservables siguen a la agenda
    return toDto(row);
  }

  async remove(userId: string, blockId: string): Promise<void> {
    const profile = await this.profiles.requireProfile(userId, 'write');
    await this.findOwn(profile.id, blockId);
    await this.prisma.weeklyAvailability.delete({ where: { id: blockId } });
    await this.slots.syncTeacher(profile.id); // BE-02: los horarios reservables siguen a la agenda
  }

  /** Reemplaza la agenda completa en una transacción ("Guardar agenda" de la grilla). */
  async replaceAll(userId: string, input: WeeklyAvailabilityInput): Promise<WeeklyAvailabilityDto> {
    const profile = await this.profiles.requireProfile(userId, 'write');
    // Los solapamientos entre los bloques nuevos ya los rechazó weeklyAvailabilitySchema.
    this.assertOffered(profile, input.blocks, 'blocks.');
    await this.guardOverlap(() =>
      this.prisma.$transaction([
        this.prisma.weeklyAvailability.deleteMany({ where: { teacherProfileId: profile.id } }),
        this.prisma.weeklyAvailability.createMany({
          data: input.blocks.map((b) => ({ teacherProfileId: profile.id, ...toData(b) })),
        }),
      ]),
    );
    await this.slots.syncTeacher(profile.id); // BE-02: los horarios reservables siguen a la agenda
    return this.load(profile.id);
  }

  // ───────────── helpers ─────────────

  private async load(teacherProfileId: string): Promise<WeeklyAvailabilityDto> {
    const rows = await this.prisma.weeklyAvailability.findMany({
      where: { teacherProfileId },
      select: blockSelect,
      orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
    });
    const blocks = rows.map(toDto);
    return {
      timeZone: 'America/Argentina/Buenos_Aires',
      blocks,
      classesPerWeek: blocks.reduce((sum, b) => sum + b.classesPerWeek, 0),
    };
  }

  private async findOwn(teacherProfileId: string, blockId: string): Promise<void> {
    const block = await this.prisma.weeklyAvailability.findFirst({
      where: { id: blockId, teacherProfileId },
      select: { id: true },
    });
    if (!block) throw notFound('El bloque no existe.');
  }

  /** Cada bloque tiene que ser de una materia que dicta y de un tipo de clase que ofrece con precio. */
  private assertOffered(
    profile: OwnProfile,
    blocks: Pick<WeeklyAvailabilityBlockInput, 'subjectId' | 'classType'>[],
    prefix = '',
  ): void {
    const offers = new Map(profile.subjects.map((s) => [s.subjectId, s]));
    const errors: FieldError[] = [];
    blocks.forEach((b, i) => {
      const path = prefix ? `${prefix}${i}.` : '';
      const offer = offers.get(b.subjectId);
      if (!offer) {
        errors.push({
          field: `${path}subjectId`,
          message: 'No dictás esta materia. Agregala a tu perfil primero.',
        });
      } else if (b.classType === 'INDIVIDUAL' && offer.individualPriceCents === null) {
        errors.push({
          field: `${path}classType`,
          message: `No ofrecés clases individuales de ${offer.subject.name}. Cargá el precio en tu perfil.`,
        });
      } else if (b.classType === 'GROUP' && offer.groupPriceCents === null) {
        errors.push({
          field: `${path}classType`,
          message: `No ofrecés clases grupales de ${offer.subject.name}. Cargá el precio en tu perfil.`,
        });
      }
    });
    if (errors.length > 0) {
      throw new ApiProblem(400, 'VALIDATION_ERROR', 'Solicitud inválida', undefined, errors);
    }
  }

  /** Mensaje claro si el bloque se pisa con otro del mismo día (la base igual lo impide). */
  private async assertNoOverlap(
    teacherProfileId: string,
    b: WeeklyAvailabilityBlockInput,
    exceptId?: string,
  ): Promise<void> {
    const other = await this.prisma.weeklyAvailability.findFirst({
      where: {
        teacherProfileId,
        weekday: b.weekday,
        startMinute: { lt: timeToMinutes(b.endTime) },
        endMinute: { gt: timeToMinutes(b.startTime) },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { startMinute: true, endMinute: true },
    });
    if (other) {
      throw conflict(
        `Se pisa con tu bloque del ${WEEKDAY_LABELS[b.weekday].toLowerCase()} de ${minutesToTime(
          other.startMinute,
        )} a ${minutesToTime(other.endMinute)}.`,
      );
    }
  }

  /** Si dos pedidos simultáneos pasan el chequeo, la restricción EXCLUDE de la base corta: 409. */
  private async guardOverlap<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof Error && error.message.includes('weekly_availability_no_overlap')) {
        throw conflict('El bloque se pisa con otro de tu agenda del mismo día.');
      }
      throw error;
    }
  }
}

function toData(b: WeeklyAvailabilityBlockInput) {
  const individual = b.classType === 'INDIVIDUAL';
  return {
    weekday: b.weekday,
    startMinute: timeToMinutes(b.startTime),
    endMinute: timeToMinutes(b.endTime),
    subjectId: b.subjectId,
    classType: b.classType,
    classDurationMinutes: b.classDurationMinutes,
    minStudents: individual ? 1 : (b.minStudents ?? 1),
    maxStudents: individual ? 1 : b.maxStudents!,
    // Obligatorio: weeklyAvailabilityBlockSchema lo exige (BR-24).
    meetingUrl: b.meetingUrl!,
  };
}

function toDto(row: BlockRow): WeeklyAvailabilityBlockDto {
  return {
    id: row.id,
    weekday: row.weekday as Weekday,
    startTime: minutesToTime(row.startMinute),
    endTime: minutesToTime(row.endMinute),
    subjectId: row.subjectId,
    subjectName: row.subject.name,
    classType: row.classType,
    classDurationMinutes: row.classDurationMinutes as ClassDurationMinutes,
    minStudents: row.minStudents,
    maxStudents: row.maxStudents,
    meetingUrl: row.meetingUrl,
    classesPerWeek: (row.endMinute - row.startMinute) / row.classDurationMinutes,
  };
}
