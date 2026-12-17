import { describe, expect, it } from 'vitest';
import { parseEnvelope, toEnvelope } from './envelope';
import { ATTEMPT_HEADER, decideOnFailure, errorSummary, retriesFromHeaders } from './retry-policy';
import {
  ALL_QUEUES,
  EXCHANGES,
  MAX_RETRIES,
  RETRY_DELAYS,
  deadQueueName,
  mainQueueArguments,
  retryQueueArguments,
  retryRoutingKey,
} from './topology';

const ROW = {
  id: '6f1c1c4e-3a0b-4b8c-9a55-1d2e3f4a5b6c',
  routingKey: 'booking.confirmed',
  payload: { bookingId: 'b5f0e8f2-6a5e-4c1a-9d3b-0a1b2c3d4e5f' },
  createdAt: new Date('2026-12-17T14:30:00.000Z'),
};

describe('envoltorio de eventos', () => {
  it('arma el envoltorio desde la fila del outbox: el eventId es el id de la fila', () => {
    expect(toEnvelope(ROW)).toEqual({
      eventId: ROW.id,
      type: 'booking.confirmed',
      version: 1,
      occurredAt: '2026-12-17T14:30:00.000Z',
      payload: ROW.payload,
    });
  });

  it('un payload que no es objeto queda envuelto en { value }', () => {
    expect(toEnvelope({ ...ROW, payload: 'x' }).payload).toEqual({ value: 'x' });
    expect(toEnvelope({ ...ROW, payload: [1] }).payload).toEqual({ value: [1] });
  });

  it('lee de vuelta lo que publica', () => {
    const buffer = Buffer.from(JSON.stringify(toEnvelope(ROW)));
    expect(parseEnvelope(buffer)).toEqual(toEnvelope(ROW));
  });

  it('rechaza mensajes que no son JSON o no cumplen el contrato', () => {
    expect(parseEnvelope(Buffer.from('no es json'))).toBeNull();
    expect(parseEnvelope(Buffer.from(JSON.stringify({ type: 'x' })))).toBeNull();
    const sinUuid = { ...toEnvelope(ROW), eventId: '123' };
    expect(parseEnvelope(Buffer.from(JSON.stringify(sinUuid)))).toBeNull();
  });
});

describe('reintentos', () => {
  it('reintenta 5 veces con espera creciente y después manda a .dead', () => {
    const decisions = Array.from({ length: MAX_RETRIES + 1 }, (_, i) => decideOnFailure(i));
    expect(decisions.slice(0, MAX_RETRIES).map((d) => d.action)).toEqual(
      Array(MAX_RETRIES).fill('retry'),
    );
    expect(
      decisions.slice(0, MAX_RETRIES).map((d) => (d.action === 'retry' ? d.delayMs : 0)),
    ).toEqual(RETRY_DELAYS.map((d) => d.ms));
    expect(decisions[MAX_RETRIES]).toEqual({ action: 'dead', attempt: MAX_RETRIES });
    const delays = RETRY_DELAYS.map((d) => d.ms);
    expect([...delays].sort((a, b) => a - b)).toEqual(delays);
  });

  it('lee los reintentos del header y trata valores raros como 0', () => {
    expect(retriesFromHeaders(undefined)).toBe(0);
    expect(retriesFromHeaders({ [ATTEMPT_HEADER]: 3 })).toBe(3);
    expect(retriesFromHeaders({ [ATTEMPT_HEADER]: '2' })).toBe(2);
    expect(retriesFromHeaders({ [ATTEMPT_HEADER]: -1 })).toBe(0);
    expect(retriesFromHeaders({ [ATTEMPT_HEADER]: 'x' })).toBe(0);
  });

  it('resume el error sin stack y con largo acotado', () => {
    expect(errorSummary(new TypeError('falló'))).toBe('TypeError: falló');
    expect(errorSummary('a'.repeat(600))).toHaveLength(500);
  });
});

describe('topología', () => {
  it('cada cola manda lo rechazado a <cola>.dead por estudioya.dlx', () => {
    for (const q of ALL_QUEUES) {
      expect(mainQueueArguments(q.name)).toEqual({
        'x-dead-letter-exchange': EXCHANGES.dlx,
        'x-dead-letter-routing-key': q.name,
      });
      expect(deadQueueName(q.name)).toBe(`${q.name}.dead`);
    }
  });

  it('las colas de espera vencen y vuelven por estudioya.requeue con la routing key <espera>.<cola>', () => {
    expect(retryQueueArguments(5000)).toEqual({
      'x-message-ttl': 5000,
      'x-dead-letter-exchange': EXCHANGES.requeue,
    });
    expect(retryRoutingKey('30s', 'notifications.email')).toBe('30s.notifications.email');
  });

  it('notifications.email recibe todos los eventos que hoy escribe la API', () => {
    const email = ALL_QUEUES.find((q) => q.name === 'notifications.email');
    expect(email?.routingKeys).toEqual(
      expect.arrayContaining([
        'teacher.approved',
        'teacher.rejected',
        'booking.created',
        'booking.payment_reported',
        'booking.confirmed',
        'booking.rejected',
        'booking.cancelled',
        'booking.expired',
        'booking.confirmation_reminder',
        'booking.refund_done',
        'booking.class_reminder',
        'support.ticket.created',
      ]),
    );
  });
});
