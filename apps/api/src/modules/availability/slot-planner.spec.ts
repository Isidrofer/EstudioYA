import { describe, expect, it } from 'vitest';
import { AR_TIME_ZONE } from '../../common/time-zone';
import { msUntilNextDailyRun } from './slot-generation.scheduler';
import {
  diffAgendaSlots,
  planAgendaSlots,
  type AgendaBlock,
  type ExistingSlot,
  type PlannedSlot,
  type PriceList,
} from './slot-planner';

const S1 = 'subject-1';
const LINK = 'https://meet.google.com/abc';
const prices: PriceList = new Map([
  [S1, { individualPriceCents: 1_500_000, groupPriceCents: 900_000 }],
]);
/** Lunes 21/12/2026 a las 10:00 de Argentina. */
const NOW = new Date('2026-12-21T13:00:00Z');
const opts = { now: NOW, days: 28, timeZone: AR_TIME_ZONE };

const block = (over: Partial<AgendaBlock> = {}): AgendaBlock => ({
  weekday: 1,
  startMinute: 18 * 60,
  endMinute: 20 * 60,
  subjectId: S1,
  classType: 'INDIVIDUAL',
  classDurationMinutes: 60,
  minStudents: 1,
  maxStudents: 1,
  meetingUrl: LINK,
  ...over,
});

describe('planAgendaSlots', () => {
  it('lunes 18–20 con clases de 1 h: 2 clases por semana durante 4 semanas, en UTC', () => {
    const slots = planAgendaSlots([block()], prices, opts);
    expect(slots).toHaveLength(8);
    expect(slots[0]!.startsAt.toISOString()).toBe('2026-12-21T21:00:00.000Z'); // hoy 18:00
    expect(slots[1]!.startsAt.toISOString()).toBe('2026-12-21T22:00:00.000Z');
    expect(slots[7]!.endsAt.toISOString()).toBe('2027-01-11T23:00:00.000Z'); // 4.º lunes, 20:00
    expect(slots.every((s) => s.priceCents === 1_500_000 && s.meetingUrl === LINK)).toBe(true);
  });

  it('no genera clases que ya empezaron o pasaron', () => {
    const slots = planAgendaSlots(
      [block({ startMinute: 8 * 60, endMinute: 12 * 60 })],
      prices,
      opts,
    );
    // Hoy son las 10:00 en punto: la clase de 10 ya empieza y no se genera; queda la de 11 a 12,
    // más 4 clases en cada uno de los otros 3 lunes.
    expect(slots).toHaveLength(1 + 4 * 3);
    expect(slots[0]!.startsAt.toISOString()).toBe('2026-12-21T14:00:00.000Z');
  });

  it('grupal con clases de 90 min usa el precio grupal y los cupos del bloque', () => {
    const slots = planAgendaSlots(
      [
        block({
          weekday: 3,
          startMinute: 18 * 60,
          endMinute: 21 * 60,
          classType: 'GROUP',
          classDurationMinutes: 90,
          minStudents: 2,
          maxStudents: 5,
        }),
      ],
      prices,
      opts,
    );
    expect(slots).toHaveLength(8);
    expect(slots[0]!).toMatchObject({ priceCents: 900_000, minStudents: 2, maxStudents: 5 });
    expect(slots[0]!.startsAt.toISOString()).toBe('2026-12-23T21:00:00.000Z'); // miércoles 18:00
    expect(slots[0]!.endsAt.toISOString()).toBe('2026-12-23T22:30:00.000Z');
  });

  it('un bloque hasta las 24:00 termina a la medianoche (03:00 UTC del día siguiente)', () => {
    const slots = planAgendaSlots(
      [block({ weekday: 2, startMinute: 23 * 60, endMinute: 1440 })],
      prices,
      opts,
    );
    expect(slots[0]!.endsAt.toISOString()).toBe('2026-12-23T03:00:00.000Z');
  });

  it('ignora bloques de una materia sin precio para ese tipo de clase', () => {
    const noGroup: PriceList = new Map([
      [S1, { individualPriceCents: 1_500_000, groupPriceCents: null }],
    ]);
    expect(planAgendaSlots([block({ classType: 'GROUP', maxStudents: 4 })], noGroup, opts)).toEqual(
      [],
    );
  });
});

const existing = (p: PlannedSlot, over: Partial<ExistingSlot> = {}): ExistingSlot => ({
  id: `id-${p.startsAt.toISOString()}`,
  ...p,
  activeBookings: 0,
  totalBookings: 0,
  ...over,
});

describe('diffAgendaSlots', () => {
  const planned = planAgendaSlots([block()], prices, opts);

  it('sin horarios: crea todos; con los mismos: no cambia nada (idempotente)', () => {
    expect(diffAgendaSlots([], planned).create).toHaveLength(8);
    const same = diffAgendaSlots(
      planned.map((p) => existing(p)),
      planned,
    );
    expect(same).toEqual({
      create: [],
      update: [],
      remove: [],
      cancel: [],
      keptWithBookings: [],
      skipped: [],
    });
  });

  it('sin reservas: actualiza precio, cupos y link', () => {
    const old = existing(planned[0]!, { priceCents: 1_000_000, meetingUrl: 'https://viejo' });
    const d = diffAgendaSlots([old], [planned[0]!]);
    expect(d.update).toEqual([{ id: old.id, data: { meetingUrl: LINK, priceCents: 1_500_000 } }]);
  });

  it('con reservas activas: solo actualiza el link (el precio ya lo aceptó el alumno)', () => {
    const old = existing(planned[0]!, {
      priceCents: 1_000_000,
      meetingUrl: 'https://viejo',
      activeBookings: 1,
      totalBookings: 1,
    });
    expect(diffAgendaSlots([old], [planned[0]!]).update).toEqual([
      { id: old.id, data: { meetingUrl: LINK } },
    ]);
  });

  it('lo que ya no está en la agenda: se borra, se cancela si tuvo reservas inactivas, o se deja si tiene activas', () => {
    const [a, b, c] = planned
      .slice(0, 3)
      .map((p, i) =>
        existing(
          p,
          i === 1 ? { totalBookings: 2 } : i === 2 ? { activeBookings: 1, totalBookings: 1 } : {},
        ),
      );
    const d = diffAgendaSlots([a!, b!, c!], []);
    expect(d.remove).toEqual([a!.id]);
    expect(d.cancel).toEqual([b!.id]);
    expect(d.keptWithBookings.map((s) => s.id)).toEqual([c!.id]);
  });

  it('no crea clases que se pisan con un horario reservado que se dejó o con uno cargado a mano', () => {
    // Antes: clase de 18:00 a 19:30 con una reserva. Ahora la agenda dice clases de 1 h (18–19 y 19–20).
    const reserved = existing(
      { ...planned[0]!, endsAt: new Date(planned[0]!.startsAt.getTime() + 90 * 60_000) },
      { activeBookings: 1, totalBookings: 1 },
    );
    const manual = { startsAt: planned[2]!.startsAt, endsAt: planned[2]!.endsAt };
    const d = diffAgendaSlots([reserved], planned, [manual]);
    expect(d.keptWithBookings).toHaveLength(1);
    expect(d.skipped.map((s) => s.startsAt)).toEqual([
      planned[0]!.startsAt,
      planned[1]!.startsAt,
      planned[2]!.startsAt,
    ]);
    expect(d.create).toHaveLength(5);
  });
});

describe('msUntilNextDailyRun', () => {
  it('apunta a las próximas 03:00 de Argentina (06:00 UTC)', () => {
    expect(msUntilNextDailyRun(new Date('2026-12-21T05:00:00Z'))).toBe(60 * 60_000); // 02:00 AR → 1 h
    expect(msUntilNextDailyRun(new Date('2026-12-21T06:00:00Z'))).toBe(24 * 60 * 60_000); // justo 03:00 → mañana
    expect(msUntilNextDailyRun(new Date('2026-12-21T13:00:00Z'))).toBe(17 * 60 * 60_000); // 10:00 AR
  });
});
