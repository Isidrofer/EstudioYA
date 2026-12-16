import {
  BOOKING_CUTOFF_HOURS_BEFORE_START,
  BOOKING_PAYMENT_WINDOW_MINUTES,
  FREE_CANCELLATION_HOURS,
  type BookingStatus,
} from '@estudioya/shared';

/** Reglas puras de las reservas (BE-04), sin base de datos: se testean en booking-rules.spec.ts. */

const HOUR = 3_600_000;

/**
 * Plazo para transferir y avisar (BR-06): 10 minutos desde la reserva, pero nunca más allá de
 * 2 h antes del inicio. Devuelve null si ya pasó ese corte: la clase ya no se puede reservar.
 */
export function paymentDueAtFor(now: Date, startsAt: Date): Date | null {
  const cutoff = new Date(startsAt.getTime() - BOOKING_CUTOFF_HOURS_BEFORE_START * HOUR);
  if (cutoff <= now) return null;
  const due = new Date(now.getTime() + BOOKING_PAYMENT_WINDOW_MINUTES * 60_000);
  return due < cutoff ? due : cutoff;
}

/** Estados en los que el alumno ya transfirió (o dice haberlo hecho). */
const PAID: readonly BookingStatus[] = ['PAYMENT_REPORTED', 'CONFIRMED'];
const CANCELLABLE: readonly BookingStatus[] = ['PENDING_PAYMENT', 'PAYMENT_REPORTED', 'CONFIRMED'];

export type CancelOutcome =
  { allowed: true; refundDue: boolean } | { allowed: false; reason: string };

/**
 * Cancelación según BR-13:
 * - Se puede cancelar una reserva activa antes de que empiece la clase.
 * - Alumno: devolución total si cancela hasta 24 h antes; después, sin devolución.
 * - Profesor: siempre devolución total.
 * - Solo hay algo que devolver si el alumno transfirió: `PAYMENT_REPORTED` o `CONFIRMED`.
 *   (En `PENDING_PAYMENT` todavía no avisó ningún pago.)
 */
export function cancellationOutcome(args: {
  status: BookingStatus;
  startsAt: Date;
  now: Date;
  by: 'STUDENT' | 'TEACHER';
}): CancelOutcome {
  if (!CANCELLABLE.includes(args.status)) {
    return { allowed: false, reason: 'La reserva ya no está activa.' };
  }
  if (args.startsAt <= args.now) {
    return {
      allowed: false,
      reason:
        'La clase ya empezó: no se puede cancelar. Si hubo un problema, escribinos a soporte.',
    };
  }
  const paid = PAID.includes(args.status);
  if (args.by === 'TEACHER') return { allowed: true, refundDue: paid };
  const inTime = args.startsAt.getTime() - args.now.getTime() >= FREE_CANCELLATION_HOURS * HOUR;
  return { allowed: true, refundDue: paid && inTime };
}

/** Hasta cuándo el alumno cancela con devolución total (BR-13). */
export const freeCancellationUntil = (startsAt: Date) =>
  new Date(startsAt.getTime() - FREE_CANCELLATION_HOURS * HOUR);

// ───────────── BE-08: pago por transferencia ─────────────

/**
 * El alumno avisa "Ya transferí" mientras la reserva está pendiente y dentro del plazo (BR-06).
 * Si ya avisó, puede volver a mandar el comprobante (lo reemplaza) hasta que empiece la clase.
 */
export function canReportPayment(args: {
  status: BookingStatus;
  paymentDueAt: Date | null;
  startsAt: Date;
  now: Date;
}): boolean {
  if (args.status === 'PENDING_PAYMENT') return !args.paymentDueAt || args.paymentDueAt > args.now;
  if (args.status === 'PAYMENT_REPORTED') return args.startsAt > args.now;
  return false;
}

/**
 * El profesor confirma o rechaza con la reserva pendiente o con el pago informado, antes del inicio
 * (BR-12: "nunca más allá del inicio"; puede confirmar sin el aviso del alumno).
 */
export function canDecidePayment(args: {
  status: BookingStatus;
  startsAt: Date;
  now: Date;
}): boolean {
  return (
    (args.status === 'PENDING_PAYMENT' || args.status === 'PAYMENT_REPORTED') &&
    args.startsAt > args.now
  );
}

/** "Devolución hecha": solo si corresponde devolver (BR-13) y todavía no se marcó. */
export function canMarkRefundDone(args: {
  status: BookingStatus;
  refundDue: boolean;
  refundDoneAt: Date | null;
}): boolean {
  return args.status === 'CANCELLED' && args.refundDue && !args.refundDoneAt;
}

/**
 * BR-13: una grupal se cancela si 24 h antes del inicio no llega a `minStudents`.
 * Con mínimo 1 no hay nada que cancelar (una grupal vacía simplemente no se da).
 */
export function groupBelowMinimum(args: {
  classType: 'INDIVIDUAL' | 'GROUP';
  minStudents: number;
  activeBookings: number;
  startsAt: Date;
  now: Date;
}): boolean {
  if (args.classType !== 'GROUP' || args.minStudents <= 1) return false;
  const inWindow =
    args.startsAt > args.now &&
    args.startsAt.getTime() - args.now.getTime() <= FREE_CANCELLATION_HOURS * HOUR;
  return inWindow && args.activeBookings < args.minStudents;
}
