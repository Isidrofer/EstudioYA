import type { Prisma } from '@prisma/client';

/**
 * Reservas que ocupan lugar AHORA: `PAYMENT_REPORTED`, `CONFIRMED` y `PENDING_PAYMENT` con el plazo
 * para transferir vigente (BR-06). Una `PENDING_PAYMENT` vencida ya no ocupa lugar aunque todavía no
 * la haya marcado `EXPIRED` ningún job (el job es de BE-08; BE-04 las vence al tocarlas).
 */
export const activeBookingWhere = (now: Date): Prisma.BookingWhereInput => ({
  OR: [
    { status: { in: ['PAYMENT_REPORTED', 'CONFIRMED'] } },
    { status: 'PENDING_PAYMENT', OR: [{ paymentDueAt: null }, { paymentDueAt: { gt: now } }] },
  ],
});

/** Reservas `PENDING_PAYMENT` cuyo plazo para transferir ya venció (BR-06). */
export const overduePendingWhere = (now: Date): Prisma.BookingWhereInput => ({
  status: 'PENDING_PAYMENT',
  paymentDueAt: { lte: now },
});

/**
 * Clave del lock por profesor que comparten la sincronización de horarios (BE-02) y las reservas
 * (BE-04): así el profesor no puede cambiar o borrar un horario mientras alguien lo está reservando.
 */
export const teacherSlotsLockKey = (teacherProfileId: string) => `slots:${teacherProfileId}`;
