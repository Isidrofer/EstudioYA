import { z } from 'zod';
import type { ClassType } from '../constants';

/**
 * Horarios reservables (BE-02). Se generan a partir de la agenda semanal (BE-01) para los
 * próximos `SLOT_GENERATION_HORIZON_DAYS` días y se mantienen sincronizados con ella.
 */

/** Días hacia adelante que se generan desde la agenda semanal: "las próximas 4 semanas" (D-07). */
export const SLOT_GENERATION_HORIZON_DAYS = 28;
/**
 * Un horario deja de poder reservarse 2 h antes de empezar (BR-06: el plazo para transferir nunca
 * va más allá de 2 h antes del inicio). La consulta pública no muestra los que ya pasaron ese corte.
 */
export const BOOKING_CUTOFF_HOURS_BEFORE_START = 2;
/** Rango máximo que se puede pedir en `GET /teachers/:teacherId/availability`. */
export const MAX_AVAILABILITY_RANGE_DAYS = 31;

/** Importe de una clase para un alumno (BR-02): precio por hora × duración / 60, redondeado. */
export const classAmountCents = (pricePerHourCents: number, durationMinutes: number): number =>
  Math.round((pricePerHourCents * durationMinutes) / 60);

/** `GET /teachers/:teacherId/availability`: por defecto, desde ahora hasta el fin del horizonte. */
export const teacherAvailabilityQuerySchema = z
  .object({
    from: z
      .string()
      .datetime({ offset: true, message: 'Usá una fecha ISO 8601 (ej. 2026-12-20T00:00:00Z)' })
      .optional(),
    to: z
      .string()
      .datetime({ offset: true, message: 'Usá una fecha ISO 8601 (ej. 2026-12-27T00:00:00Z)' })
      .optional(),
    subjectId: z.string().uuid().optional(),
  })
  .strict()
  .refine((v) => !v.from || !v.to || new Date(v.from) < new Date(v.to), {
    path: ['to'],
    message: '`to` tiene que ser posterior a `from`',
  })
  .refine(
    (v) =>
      !v.from ||
      !v.to ||
      new Date(v.to).getTime() - new Date(v.from).getTime() <=
        MAX_AVAILABILITY_RANGE_DAYS * 86_400_000,
    { path: ['to'], message: `El rango puede ser de hasta ${MAX_AVAILABILITY_RANGE_DAYS} días` },
  );
export type TeacherAvailabilityQuery = z.infer<typeof teacherAvailabilityQuerySchema>;

/** Un horario que un alumno puede reservar. Sin link de videollamada: se ve recién con la reserva confirmada. */
export interface AvailableSlotDto {
  id: string;
  /** UTC (ISO 8601). La web lo muestra en hora de Argentina (BR-16). */
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  subjectId: string;
  subjectName: string;
  classType: ClassType;
  /** Precio por hora por alumno. */
  priceCents: number;
  /** Lo que paga un alumno por esta clase (BR-02). */
  amountCents: number;
  minStudents: number;
  maxStudents: number;
  /** Lugares libres: cupo menos reservas activas. */
  seatsLeft: number;
}

export interface TeacherAvailabilityDto {
  teacherId: string;
  from: string;
  to: string;
  slots: AvailableSlotDto[];
}
