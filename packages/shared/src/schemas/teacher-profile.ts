import { z } from 'zod';
import type { TeacherStatus, TeacherType } from '../teacher-rules';
import type { TeacherSubjectOfferDto } from './teacher-search';

/**
 * Gestión del perfil del profesor ya aprobado (BE-13): `/teachers/me`.
 * Los datos que se verificaron con la documentación (tipo, facultad, carrera, año de egreso)
 * no se editan acá: se cambian por soporte para que el admin los vuelva a revisar.
 */

/** Foto de perfil: JPG o PNG, hasta 2 MB. Se le quitan los metadatos (ubicación, etc.) al guardarla. */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const ALLOWED_AVATAR_FORMATS_LABEL = 'JPG o PNG';

/** `PATCH /teachers/me`: solo los campos que se mandan (sin ninguno, la API responde 400). */
export const teacherProfileUpdateSchema = z
  .object({
    bio: z.string().trim().min(30, 'Contanos un poco más (mínimo 30 caracteres)').max(1000),
    /** "Acepto consultas posclase" (BR-22). */
    acceptsPostClassQuestions: z.boolean(),
  })
  .partial()
  .strict(
    'Ese dato no se puede cambiar desde acá. Tipo de profesor, facultad, carrera y año de egreso se cambian por soporte.',
  );
export type TeacherProfileUpdateInput = z.infer<typeof teacherProfileUpdateSchema>;

/**
 * `PUT /teachers/me/subjects/:subjectId`: precios por hora en centavos (el grupal es POR ALUMNO).
 * Reemplaza la oferta completa de la materia: un precio que no se manda deja de ofrecerse.
 */
export const teacherSubjectPricesSchema = z
  .object({
    individualPriceCents: z.number().int().positive().optional(),
    groupPriceCents: z.number().int().positive().optional(),
  })
  .strict()
  .refine((v) => v.individualPriceCents !== undefined || v.groupPriceCents !== undefined, {
    message: 'Indicá al menos un precio (individual o grupal)',
    path: ['individualPriceCents'],
  });
export type TeacherSubjectPricesInput = z.infer<typeof teacherSubjectPricesSchema>;

// ───────────── Respuestas de la API ─────────────

/** Datos de cobro del profesor (BR-20). Privados: nunca aparecen en el perfil público. */
export interface TeacherPaymentInfoDto {
  paymentAlias: string | null;
  paymentHolderName: string | null;
}

/** `GET /teachers/me`: el perfil completo del profesor, con sus datos privados. */
export interface TeacherOwnProfileDto {
  id: string;
  status: TeacherStatus;
  type: TeacherType;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  faculty: { id: string; name: string } | null;
  careerName: string | null;
  graduationYear: number | null;
  bio: string | null;
  acceptsPostClassQuestions: boolean;
  subjects: TeacherSubjectOfferDto[];
  paymentInfo: TeacherPaymentInfoDto;
  /**
   * Si hoy puede recibir reservas: aprobado, con al menos una materia y con alias y titular
   * cargados (BR-11, BR-20). Si es `false`, `missingForBookings` dice qué falta.
   */
  canReceiveBookings: boolean;
  missingForBookings: ('APPROVAL' | 'SUBJECTS' | 'PAYMENT_INFO')[];
  ratingAvg: number;
  ratingCount: number;
  minutesTaught: number;
  cancellationRate: number;
}
