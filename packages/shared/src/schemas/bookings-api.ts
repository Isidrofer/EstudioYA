import { z } from 'zod';
import type { ClassType } from '../constants';
import { BOOKING_STATUSES, type BookingStatus } from './booking';

/**
 * Reservas. BE-04: crear, listar, ver y cancelar. BE-08: aviso de pago ("Ya transferí") con
 * comprobante opcional, confirmación o rechazo del profesor y "Devolución hecha".
 */

/** BR-13: el alumno cancela con devolución total hasta 24 h antes del inicio. */
export const FREE_CANCELLATION_HOURS = 24;

/** `POST /bookings`. */
export const createBookingSchema = z.object({ slotId: z.string().uuid() }).strict();
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const BOOKING_LIST_ROLES = ['student', 'teacher'] as const;
export type BookingListRole = (typeof BOOKING_LIST_ROLES)[number];
export const BOOKING_LIST_WHEN = ['upcoming', 'past'] as const;

/**
 * `GET /bookings`: mis reservas como alumno (por defecto) o las de mis clases como profesor.
 * `when=upcoming`: las que todavía no terminaron, de la más próxima a la más lejana.
 * `when=past`: las que ya terminaron, de la más reciente a la más vieja.
 */
export const bookingListQuerySchema = z
  .object({
    role: z.enum(BOOKING_LIST_ROLES).default('student'),
    when: z.enum(BOOKING_LIST_WHEN).optional(),
    status: z.enum(BOOKING_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
export type BookingListQuery = z.infer<typeof bookingListQuerySchema>;

/** `POST /bookings/:bookingId/cancel`. El profesor siempre explica el motivo; el alumno puede no hacerlo. */
export const cancelBookingSchema = z.preprocess(
  // El alumno puede cancelar sin mandar cuerpo.
  (v) => v ?? {},
  z
    .object({
      reason: z
        .string()
        .trim()
        .min(10, 'Explicá el motivo (mínimo 10 caracteres)')
        .max(500)
        .optional(),
    })
    .strict(),
);
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;

/** Comprobante de transferencia: PDF, JPG o PNG, hasta 5 MB (validado por contenido). */
export const MAX_PAYMENT_PROOF_BYTES = 5 * 1024 * 1024;

/** `POST /bookings/:bookingId/reject`: el profesor siempre explica por qué. */
export const rejectBookingSchema = z
  .object({
    reason: z.string().trim().min(10, 'Explicá el motivo (mínimo 10 caracteres)').max(500),
  })
  .strict();
export type RejectBookingInput = z.infer<typeof rejectBookingSchema>;

// ───────────── Respuestas de la API ─────────────

export interface BookingDto {
  id: string;
  status: BookingStatus;
  /** Quién está mirando la reserva: cambia qué datos privados vienen. */
  viewerRole: 'STUDENT' | 'TEACHER';
  /** UTC (ISO 8601). */
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  classType: ClassType;
  subject: { id: string; name: string };
  teacher: { id: string; firstName: string; lastName: string; avatarUrl: string | null };
  student: { id: string; firstName: string; lastName: string };
  /** Lo que el alumno le transfiere al profesor, congelado al reservar (BR-02). Sin comisión (BR-01). */
  amountCents: number;
  /** Hasta cuándo puede transferir y avisar (BR-06). */
  paymentDueAt: string | null;
  /**
   * Alias y titular del profesor (BR-20). Solo para el alumno de la reserva y mientras espera el pago
   * (`PENDING_PAYMENT` o `PAYMENT_REPORTED`); si no, `null`.
   */
  paymentInfo: { paymentAlias: string; paymentHolderName: string } | null;
  /** Link de la videollamada: el alumno lo ve con la reserva `CONFIRMED`; el profesor, siempre. */
  meetingUrl: string | null;
  paymentReportedAt: string | null;
  confirmedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  cancelledAt: string | null;
  cancelledBy: 'STUDENT' | 'TEACHER' | 'SYSTEM' | 'ADMIN' | null;
  cancelReason: string | null;
  /** Corresponde devolver el dinero al alumno (BR-13). La devolución la hace el profesor. */
  refundDue: boolean;
  refundDoneAt: string | null;
  completedAt: string | null;
  createdAt: string;
  /** Si el alumno adjuntó comprobante. Solo lo descargan el profesor y los admins. */
  hasPaymentProof: boolean;
  /** Datos del comprobante, solo para el profesor. */
  paymentProof: { mimeType: string; sizeBytes: number } | null;
  /** Si quien mira la puede cancelar ahora. */
  canCancel: boolean;
  /** Alumno: puede avisar "Ya transferí" (o cambiar el comprobante si ya avisó). */
  canReportPayment: boolean;
  /** Profesor: puede confirmar que recibió el pago (BR-12). */
  canConfirm: boolean;
  /** Profesor: puede rechazar la reserva con motivo. */
  canReject: boolean;
  /** Profesor: puede marcar la devolución como hecha (BR-13). */
  canMarkRefundDone: boolean;
  /** Hasta cuándo el alumno cancela con devolución total (inicio − 24 h, BR-13). */
  freeCancellationUntil: string;
}
