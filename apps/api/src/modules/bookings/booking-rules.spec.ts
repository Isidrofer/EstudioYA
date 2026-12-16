import { describe, expect, it } from 'vitest';
import {
  canDecidePayment,
  canMarkRefundDone,
  canReportPayment,
  cancellationOutcome,
  freeCancellationUntil,
  groupBelowMinimum,
  paymentDueAtFor,
} from './booking-rules';

const NOW = new Date('2026-12-21T13:00:00Z');
const inHours = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

describe('paymentDueAtFor (BR-06)', () => {
  it('da 10 minutos para transferir cuando la clase es más adelante', () => {
    expect(paymentDueAtFor(NOW, inHours(48))?.toISOString()).toBe('2026-12-21T13:10:00.000Z');
  });

  it('nunca más allá de 2 h antes del inicio', () => {
    // Clase en 2 h 05 min: el corte (inicio − 2 h) llega antes que los 10 minutos.
    const startsAt = new Date(NOW.getTime() + (2 * 60 + 5) * 60_000);
    expect(paymentDueAtFor(NOW, startsAt)?.toISOString()).toBe('2026-12-21T13:05:00.000Z');
  });

  it('a 2 h o menos del inicio ya no se puede reservar', () => {
    expect(paymentDueAtFor(NOW, inHours(2))).toBeNull();
    expect(paymentDueAtFor(NOW, inHours(1))).toBeNull();
  });
});

describe('cancellationOutcome (BR-13)', () => {
  const at = (h: number) => ({ startsAt: inHours(h), now: NOW });

  it('alumno: devolución total si cancela con 24 h o más y ya había transferido', () => {
    expect(cancellationOutcome({ ...at(24), status: 'CONFIRMED', by: 'STUDENT' })).toEqual({
      allowed: true,
      refundDue: true,
    });
    expect(cancellationOutcome({ ...at(30), status: 'PAYMENT_REPORTED', by: 'STUDENT' })).toEqual({
      allowed: true,
      refundDue: true,
    });
  });

  it('alumno: sin devolución si cancela con menos de 24 h', () => {
    expect(cancellationOutcome({ ...at(23.9), status: 'CONFIRMED', by: 'STUDENT' })).toEqual({
      allowed: true,
      refundDue: false,
    });
  });

  it('profesor: siempre devolución total si había pago, aunque falte poco', () => {
    expect(cancellationOutcome({ ...at(1), status: 'CONFIRMED', by: 'TEACHER' })).toEqual({
      allowed: true,
      refundDue: true,
    });
  });

  it('sin pago avisado (PENDING_PAYMENT) no hay nada que devolver', () => {
    expect(cancellationOutcome({ ...at(48), status: 'PENDING_PAYMENT', by: 'STUDENT' })).toEqual({
      allowed: true,
      refundDue: false,
    });
    expect(cancellationOutcome({ ...at(48), status: 'PENDING_PAYMENT', by: 'TEACHER' })).toEqual({
      allowed: true,
      refundDue: false,
    });
  });

  it('no se puede cancelar una reserva que no está activa ni una clase que ya empezó', () => {
    for (const status of ['CANCELLED', 'EXPIRED', 'REJECTED', 'COMPLETED'] as const) {
      expect(cancellationOutcome({ ...at(48), status, by: 'STUDENT' }).allowed).toBe(false);
    }
    expect(cancellationOutcome({ ...at(0), status: 'CONFIRMED', by: 'TEACHER' }).allowed).toBe(
      false,
    );
    expect(cancellationOutcome({ ...at(-1), status: 'CONFIRMED', by: 'STUDENT' }).allowed).toBe(
      false,
    );
  });

  it('freeCancellationUntil es el inicio menos 24 h', () => {
    expect(freeCancellationUntil(inHours(48)).toISOString()).toBe(inHours(24).toISOString());
  });
});

describe('BE-08: reglas del pago por transferencia', () => {
  it('canReportPayment: pendiente dentro del plazo, o ya avisado antes del inicio (cambiar comprobante)', () => {
    const base = { startsAt: inHours(48), now: NOW };
    expect(
      canReportPayment({ ...base, status: 'PENDING_PAYMENT', paymentDueAt: inHours(0.1) }),
    ).toBe(true);
    expect(
      canReportPayment({ ...base, status: 'PENDING_PAYMENT', paymentDueAt: inHours(-0.1) }),
    ).toBe(false);
    expect(
      canReportPayment({ ...base, status: 'PAYMENT_REPORTED', paymentDueAt: inHours(-1) }),
    ).toBe(true);
    expect(
      canReportPayment({
        ...base,
        status: 'PAYMENT_REPORTED',
        paymentDueAt: null,
        startsAt: inHours(-1),
      }),
    ).toBe(false);
    expect(canReportPayment({ ...base, status: 'CONFIRMED', paymentDueAt: null })).toBe(false);
  });

  it('canDecidePayment: el profesor confirma o rechaza pendiente o informado, solo antes del inicio (BR-12)', () => {
    expect(canDecidePayment({ status: 'PENDING_PAYMENT', startsAt: inHours(5), now: NOW })).toBe(
      true,
    );
    expect(canDecidePayment({ status: 'PAYMENT_REPORTED', startsAt: inHours(5), now: NOW })).toBe(
      true,
    );
    expect(canDecidePayment({ status: 'PAYMENT_REPORTED', startsAt: inHours(0), now: NOW })).toBe(
      false,
    );
    expect(canDecidePayment({ status: 'CONFIRMED', startsAt: inHours(5), now: NOW })).toBe(false);
    expect(canDecidePayment({ status: 'EXPIRED', startsAt: inHours(5), now: NOW })).toBe(false);
  });

  it('canMarkRefundDone: solo canceladas con devolución pendiente', () => {
    expect(canMarkRefundDone({ status: 'CANCELLED', refundDue: true, refundDoneAt: null })).toBe(
      true,
    );
    expect(canMarkRefundDone({ status: 'CANCELLED', refundDue: true, refundDoneAt: NOW })).toBe(
      false,
    );
    expect(canMarkRefundDone({ status: 'CANCELLED', refundDue: false, refundDoneAt: null })).toBe(
      false,
    );
    expect(canMarkRefundDone({ status: 'REJECTED', refundDue: false, refundDoneAt: null })).toBe(
      false,
    );
  });

  it('groupBelowMinimum (BR-13): solo grupales con mínimo > 1, dentro de las 24 h previas y sin llegar al mínimo', () => {
    const g = { classType: 'GROUP' as const, minStudents: 3, now: NOW };
    expect(groupBelowMinimum({ ...g, activeBookings: 2, startsAt: inHours(23) })).toBe(true);
    expect(groupBelowMinimum({ ...g, activeBookings: 0, startsAt: inHours(23) })).toBe(true);
    expect(groupBelowMinimum({ ...g, activeBookings: 3, startsAt: inHours(23) })).toBe(false);
    expect(groupBelowMinimum({ ...g, activeBookings: 2, startsAt: inHours(25) })).toBe(false);
    expect(groupBelowMinimum({ ...g, activeBookings: 2, startsAt: inHours(-1) })).toBe(false);
    expect(
      groupBelowMinimum({ ...g, minStudents: 1, activeBookings: 0, startsAt: inHours(23) }),
    ).toBe(false);
    expect(
      groupBelowMinimum({
        ...g,
        classType: 'INDIVIDUAL',
        activeBookings: 0,
        startsAt: inHours(23),
      }),
    ).toBe(false);
  });
});
