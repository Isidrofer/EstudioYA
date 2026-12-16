import { Injectable, StreamableFile } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  ALLOWED_AVATAR_FORMATS_LABEL,
  MAX_AVATAR_BYTES,
  type TeacherOwnProfileDto,
  type TeacherPaymentInfoDto,
  type TeacherPaymentInfoInput,
  type TeacherProfileUpdateInput,
  type TeacherSubjectPricesInput,
} from '@estudioya/shared';
import { ApiProblem, conflict, forbidden, notFound } from '../../common/api-problem';
import { detectFileType } from '../../common/file-type';
import { stripImageMetadata } from '../../common/image-metadata';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { SlotGenerationService } from '../availability/slot-generation.service';
import { AvatarUrls } from './avatar-urls';
import { priceOutOfRange, validateOfferPrices } from './teacher-prices';

const ownSelect = {
  id: true,
  status: true,
  type: true,
  bio: true,
  avatarKey: true,
  careerName: true,
  graduationYear: true,
  acceptsPostClassQuestions: true,
  paymentAlias: true,
  paymentHolderName: true,
  ratingAvg: true,
  ratingCount: true,
  minutesTaught: true,
  cancellationRate: true,
  user: { select: { firstName: true, lastName: true, status: true } },
  faculty: { select: { id: true, name: true } },
  subjects: {
    select: {
      subjectId: true,
      individualPriceCents: true,
      groupPriceCents: true,
      subject: { select: { name: true, facultyId: true } },
    },
    orderBy: { subject: { name: 'asc' } },
  },
} satisfies Prisma.TeacherProfileSelect;

export type OwnProfile = Prisma.TeacherProfileGetPayload<{ select: typeof ownSelect }>;

const NOT_A_TEACHER = 'No tenés un perfil de profesor aprobado. Para serlo, completá tu solicitud.';

/**
 * Perfil del profesor ya aprobado (BE-13): datos públicos editables, materias y precios,
 * datos de cobro y foto. Se lee también estando SUSPENDED; los cambios exigen APPROVED.
 * El acceso se decide con el estado del perfil en la base y no con el rol del token, que puede
 * seguir diciendo STUDENT hasta 15 minutos después de la aprobación.
 */
@Injectable()
export class TeacherProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly avatars: AvatarUrls,
    private readonly slots: SlotGenerationService,
  ) {}

  async getMine(userId: string): Promise<TeacherOwnProfileDto> {
    return this.toDto(await this.load(userId, 'read'));
  }

  async update(userId: string, input: TeacherProfileUpdateInput): Promise<TeacherOwnProfileDto> {
    // El chequeo de "sin cambios" va acá y no en el schema: con un campo no permitido, Zod
    // igual lo correría y el usuario vería dos errores en lugar del que importa.
    if (Object.keys(input).length === 0) {
      throw new ApiProblem(
        400,
        'VALIDATION_ERROR',
        'Solicitud inválida',
        'No mandaste ningún cambio.',
      );
    }
    const profile = await this.load(userId, 'write');
    await this.prisma.teacherProfile.update({
      where: { id: profile.id },
      data: {
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.acceptsPostClassQuestions !== undefined
          ? { acceptsPostClassQuestions: input.acceptsPostClassQuestions }
          : {}),
      },
    });
    return this.getMine(userId);
  }

  /**
   * Agrega una materia o cambia sus precios. Reemplaza la oferta completa: un precio que no se manda
   * deja de ofrecerse. Los horarios generados sin reservas pasan al precio nuevo (BE-02); las reservas
   * ya hechas conservan su importe.
   */
  async upsertSubject(
    userId: string,
    subjectId: string,
    input: TeacherSubjectPricesInput,
  ): Promise<TeacherOwnProfileDto> {
    const profile = await this.load(userId, 'write');
    const subject = await this.prisma.subject.findUnique({
      where: { id: subjectId },
      select: { id: true },
    });
    if (!subject) throw notFound('La materia no existe.');

    const errors = validateOfferPrices(input);
    if (errors.length > 0) throw priceOutOfRange(errors);

    // Si deja de ofrecer un tipo de clase que usa su agenda semanal, primero tiene que cambiarla (BE-01).
    const dropped = [
      ...(input.individualPriceCents === undefined ? (['INDIVIDUAL'] as const) : []),
      ...(input.groupPriceCents === undefined ? (['GROUP'] as const) : []),
    ];
    if (dropped.length > 0) {
      const used = await this.prisma.weeklyAvailability.count({
        where: { teacherProfileId: profile.id, subjectId, classType: { in: [...dropped] } },
      });
      if (used > 0) {
        throw conflict(
          `Tu agenda semanal tiene ${used} bloque(s) de esta materia para clases ${dropped
            .map((t) => (t === 'INDIVIDUAL' ? 'individuales' : 'grupales'))
            .join(' y ')}. Cambialos o borralos antes de dejar de ofrecerlas.`,
        );
      }
    }

    const prices = {
      individualPriceCents: input.individualPriceCents ?? null,
      groupPriceCents: input.groupPriceCents ?? null,
    };
    await this.prisma.teacherSubject.upsert({
      where: { teacherProfileId_subjectId: { teacherProfileId: profile.id, subjectId } },
      create: { teacherProfileId: profile.id, subjectId, ...prices },
      update: prices,
    });
    // BE-02: los horarios sin reservas pasan al precio nuevo (las reservas congelan su importe).
    await this.slots.syncTeacher(profile.id);
    return this.getMine(userId);
  }

  /** Deja de dictar una materia. Tiene que quedar al menos una, sin horarios abiertos ni bloques en la agenda semanal. */
  async removeSubject(userId: string, subjectId: string): Promise<TeacherOwnProfileDto> {
    const profile = await this.load(userId, 'write');
    if (!profile.subjects.some((s) => s.subjectId === subjectId)) {
      throw notFound('No dictás esa materia.');
    }
    if (profile.subjects.length === 1) {
      throw conflict('Tenés que dictar al menos una materia. Agregá otra antes de quitar esta.');
    }
    const openSlots = await this.prisma.availabilitySlot.count({
      where: {
        teacherProfileId: profile.id,
        subjectId,
        status: 'OPEN',
        startsAt: { gt: new Date() },
      },
    });
    if (openSlots > 0) {
      throw conflict(
        `Tenés ${openSlots} horario(s) publicados de esta materia. Cancelalos antes de dejar de dictarla.`,
      );
    }
    const weeklyBlocks = await this.prisma.weeklyAvailability.count({
      where: { teacherProfileId: profile.id, subjectId },
    });
    if (weeklyBlocks > 0) {
      throw conflict(
        `Tu agenda semanal tiene ${weeklyBlocks} bloque(s) de esta materia. Cambialos o borralos antes de dejar de dictarla.`,
      );
    }
    await this.prisma.teacherSubject.delete({
      where: { teacherProfileId_subjectId: { teacherProfileId: profile.id, subjectId } },
    });
    return this.getMine(userId);
  }

  async getPaymentInfo(userId: string): Promise<TeacherPaymentInfoDto> {
    const profile = await this.load(userId, 'read');
    return { paymentAlias: profile.paymentAlias, paymentHolderName: profile.paymentHolderName };
  }

  /** Guarda alias y titular (BR-20). Los dos van juntos: no se puede borrar solo uno. */
  async savePaymentInfo(
    userId: string,
    input: TeacherPaymentInfoInput,
  ): Promise<TeacherPaymentInfoDto> {
    const profile = await this.load(userId, 'write');
    const updated = await this.prisma.teacherProfile.update({
      where: { id: profile.id },
      data: { paymentAlias: input.paymentAlias, paymentHolderName: input.paymentHolderName },
      select: { paymentAlias: true, paymentHolderName: true },
    });
    return updated;
  }

  /** Sube o reemplaza la foto de perfil. Valida el formato por contenido y le quita los metadatos. */
  async uploadAvatar(
    userId: string,
    file: Express.Multer.File | undefined,
  ): Promise<TeacherOwnProfileDto> {
    const profile = await this.load(userId, 'write');

    const invalid = (message: string) =>
      new ApiProblem(400, 'VALIDATION_ERROR', 'Solicitud inválida', undefined, [
        { field: 'file', message },
      ]);
    if (!file || file.size === 0) throw invalid('Adjuntá una imagen.');
    if (file.size > MAX_AVATAR_BYTES) throw invalid('La imagen supera los 2 MB.');

    const detected = detectFileType(file.buffer);
    if (!detected || detected.mime === 'application/pdf') {
      throw invalid(`Formato no permitido. Subí un ${ALLOWED_AVATAR_FORMATS_LABEL}.`);
    }
    const clean = stripImageMetadata(file.buffer, detected.mime);
    if (!clean) throw invalid('No pudimos leer la imagen. Probá con otra.');

    const avatarKey = `avatars/${profile.id}/${randomUUID()}.${detected.ext}`;
    await this.storage.put(avatarKey, clean);
    try {
      await this.prisma.teacherProfile.update({ where: { id: profile.id }, data: { avatarKey } });
    } catch (error) {
      await this.storage.delete(avatarKey);
      throw error;
    }
    if (profile.avatarKey) await this.storage.delete(profile.avatarKey);
    return this.getMine(userId);
  }

  async deleteAvatar(userId: string): Promise<void> {
    const profile = await this.load(userId, 'write');
    if (!profile.avatarKey) return;
    await this.prisma.teacherProfile.update({
      where: { id: profile.id },
      data: { avatarKey: null },
    });
    await this.storage.delete(profile.avatarKey);
  }

  /** Foto pública de un profesor visible (aprobado y con cuenta activa). */
  async getPublicAvatar(teacherId: string): Promise<StreamableFile> {
    const profile = await this.prisma.teacherProfile.findFirst({
      where: { id: teacherId, status: 'APPROVED', user: { status: 'ACTIVE' } },
      select: { avatarKey: true },
    });
    if (!profile?.avatarKey) throw notFound('El profesor no tiene foto.');
    const stream = await this.storage.getStream(profile.avatarKey);
    return new StreamableFile(stream, {
      type: profile.avatarKey.endsWith('.png') ? 'image/png' : 'image/jpeg',
    });
  }

  // ───────────── helpers ─────────────

  /**
   * Perfil propio para otros módulos (agenda semanal, BE-01), con las mismas reglas de acceso:
   * `read` admite SUSPENDED; `write` exige APPROVED.
   */
  requireProfile(userId: string, mode: 'read' | 'write'): Promise<OwnProfile> {
    return this.load(userId, mode);
  }

  private async load(userId: string, mode: 'read' | 'write'): Promise<OwnProfile> {
    const profile = await this.prisma.teacherProfile.findUnique({
      where: { userId },
      select: ownSelect,
    });
    if (!profile || profile.user.status !== 'ACTIVE') throw notFound(NOT_A_TEACHER);
    if (profile.status === 'SUSPENDED') {
      if (mode === 'read') return profile;
      throw forbidden('Tu perfil de profesor está suspendido. Escribinos a soporte.');
    }
    if (profile.status !== 'APPROVED') throw conflict(NOT_A_TEACHER);
    return profile;
  }

  private toDto(p: OwnProfile): TeacherOwnProfileDto {
    const missing: TeacherOwnProfileDto['missingForBookings'] = [];
    if (p.status !== 'APPROVED') missing.push('APPROVAL');
    if (p.subjects.length === 0) missing.push('SUBJECTS');
    if (!p.paymentAlias || !p.paymentHolderName) missing.push('PAYMENT_INFO');

    return {
      id: p.id,
      status: p.status,
      type: p.type,
      firstName: p.user.firstName,
      lastName: p.user.lastName,
      avatarUrl: this.avatars.urlFor(p.id, p.avatarKey),
      faculty: p.faculty,
      careerName: p.careerName,
      graduationYear: p.graduationYear,
      bio: p.bio,
      acceptsPostClassQuestions: p.acceptsPostClassQuestions,
      subjects: p.subjects.map((s) => ({
        subjectId: s.subjectId,
        subjectName: s.subject.name,
        facultyId: s.subject.facultyId,
        individualPriceCents: s.individualPriceCents,
        groupPriceCents: s.groupPriceCents,
      })),
      paymentInfo: { paymentAlias: p.paymentAlias, paymentHolderName: p.paymentHolderName },
      canReceiveBookings: missing.length === 0,
      missingForBookings: missing,
      ratingAvg: Number(p.ratingAvg),
      ratingCount: p.ratingCount,
      minutesTaught: p.minutesTaught,
      cancellationRate: Number(p.cancellationRate),
    };
  }
}
