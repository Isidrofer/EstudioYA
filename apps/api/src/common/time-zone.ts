/**
 * Conversión entre hora local de una zona horaria y UTC, sin dependencias (usa Intl).
 * Las fechas se guardan y viajan en UTC (BR-16); la agenda semanal está en hora de Argentina.
 */

export const AR_TIME_ZONE = 'America/Argentina/Buenos_Aires';

const formatters = new Map<string, Intl.DateTimeFormat>();
const formatterFor = (timeZone: string) => {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(timeZone, f);
  }
  return f;
};

/** Fecha y hora "de pared" de un instante en la zona. */
export function wallClock(instant: Date, timeZone: string) {
  const parts = Object.fromEntries(
    formatterFor(timeZone)
      .formatToParts(instant)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, Number(p.value)]),
  ) as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
  return parts;
}

/** Diferencia (ms) entre la hora local de la zona y UTC en ese instante. Argentina: −3 h. */
function offsetMs(instant: Date, timeZone: string): number {
  const w = wallClock(instant, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * Instante UTC de una fecha local + minutos desde las 00:00 en la zona (1440 = 00:00 del día siguiente).
 * Ajusta dos veces el desfasaje por si cambia ese día (horario de verano).
 */
export function zonedToUtc(
  date: { year: number; month: number; day: number },
  minuteOfDay: number,
  timeZone: string,
): Date {
  const naive = Date.UTC(date.year, date.month - 1, date.day, 0, minuteOfDay);
  let utc = naive - offsetMs(new Date(naive), timeZone);
  utc = naive - offsetMs(new Date(utc), timeZone);
  return new Date(utc);
}

/** Fecha local (año, mes, día) de un instante en la zona. */
export function localDate(instant: Date, timeZone: string) {
  const { year, month, day } = wallClock(instant, timeZone);
  return { year, month, day };
}

/** Suma días a una fecha de calendario y devuelve su día de la semana ISO (1 = lunes … 7 = domingo). */
export function addDays(date: { year: number; month: number; day: number }, days: number) {
  const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    isoWeekday: (((d.getUTCDay() + 6) % 7) + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7,
  };
}
