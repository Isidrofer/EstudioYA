import { describe, expect, it } from 'vitest';
import { addDays, AR_TIME_ZONE, localDate, zonedToUtc } from './time-zone';

describe('time-zone (Argentina, UTC−3 sin horario de verano)', () => {
  it('convierte hora local de Argentina a UTC', () => {
    expect(
      zonedToUtc({ year: 2026, month: 12, day: 21 }, 18 * 60, AR_TIME_ZONE).toISOString(),
    ).toBe('2026-12-21T21:00:00.000Z');
  });

  it('las 22:30 locales ya son el día siguiente en UTC, y 24:00 es la medianoche siguiente', () => {
    expect(
      zonedToUtc({ year: 2026, month: 12, day: 21 }, 22 * 60 + 30, AR_TIME_ZONE).toISOString(),
    ).toBe('2026-12-22T01:30:00.000Z');
    expect(zonedToUtc({ year: 2026, month: 12, day: 21 }, 1440, AR_TIME_ZONE).toISOString()).toBe(
      '2026-12-22T03:00:00.000Z',
    );
  });

  it('respeta el horario de verano en una zona que lo tiene (por si algún día vuelve)', () => {
    // Nueva York: UTC−5 en enero, UTC−4 en julio.
    expect(
      zonedToUtc({ year: 2026, month: 1, day: 15 }, 600, 'America/New_York').toISOString(),
    ).toBe('2026-01-15T15:00:00.000Z');
    expect(
      zonedToUtc({ year: 2026, month: 7, day: 15 }, 600, 'America/New_York').toISOString(),
    ).toBe('2026-07-15T14:00:00.000Z');
  });

  it('la fecha local de un instante es la de Argentina, no la de UTC', () => {
    // 02:00 UTC del 22 = 23:00 del 21 en Argentina.
    expect(localDate(new Date('2026-12-22T02:00:00Z'), AR_TIME_ZONE)).toEqual({
      year: 2026,
      month: 12,
      day: 21,
    });
  });

  it('addDays cruza fin de mes y de año y da el día de la semana ISO', () => {
    expect(addDays({ year: 2026, month: 12, day: 30 }, 3)).toEqual({
      year: 2027,
      month: 1,
      day: 2,
      isoWeekday: 6,
    });
    expect(addDays({ year: 2026, month: 12, day: 21 }, 0).isoWeekday).toBe(1); // lunes
  });
});
