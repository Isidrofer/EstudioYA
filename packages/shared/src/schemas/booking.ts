import { z } from 'zod';

/** Estados de una reserva (ADR 0003 §3.1). Mismo orden que el enum `BookingStatus` de Prisma. */
export const BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'PAYMENT_REPORTED',
  'CONFIRMED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * Reservas que ocupan cupo y bloquean solapamientos del alumno. Debe coincidir con la restricción
 * `bookings_no_student_overlap` de la migración `direct_transfer_payments`.
 */
export const ACTIVE_BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'PAYMENT_REPORTED',
  'CONFIRMED',
] as const satisfies readonly BookingStatus[];

/** Estados en los que el alumno de la reserva puede ver el alias y el titular del profesor (BR-20). */
export const PAYMENT_INFO_VISIBLE_STATUSES = [
  'PENDING_PAYMENT',
  'PAYMENT_REPORTED',
] as const satisfies readonly BookingStatus[];

export const isActiveBookingStatus = (status: BookingStatus): boolean =>
  (ACTIVE_BOOKING_STATUSES as readonly BookingStatus[]).includes(status);

/**
 * Alias de banco o billetera del profesor (BR-20): 6 a 20 caracteres, solo letras, números,
 * punto y guion. Se guarda tal como lo escribió el profesor (sin espacios al principio ni al final).
 */
export const paymentAliasSchema = z
  .string()
  .trim()
  .min(6, 'El alias tiene que tener entre 6 y 20 caracteres')
  .max(20, 'El alias tiene que tener entre 6 y 20 caracteres')
  .regex(/^[A-Za-z0-9.-]+$/, 'El alias solo puede tener letras, números, punto y guion');

/** Nombre del titular de la cuenta, tal como lo ve quien transfiere. */
export const paymentHolderNameSchema = z
  .string()
  .trim()
  .min(3, 'Escribí el nombre del titular (mínimo 3 caracteres)')
  .max(120, 'El nombre del titular puede tener hasta 120 caracteres');

/** Datos de cobro del profesor (`PUT /teachers/me/payment-info`, BE-13). */
export const teacherPaymentInfoSchema = z.object({
  paymentAlias: paymentAliasSchema,
  paymentHolderName: paymentHolderNameSchema,
});
export type TeacherPaymentInfoInput = z.infer<typeof teacherPaymentInfoSchema>;
