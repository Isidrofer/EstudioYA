/**
 * Fechas y horas en hora de Argentina (BR-16). La API manda todo en UTC (ISO 8601); la web siempre
 * lo muestra en `America/Argentina/Buenos_Aires`, sin importar la zona horaria del navegador.
 */
export const AR_TIME_ZONE = "America/Argentina/Buenos_Aires";

const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const timeFormat = new Intl.DateTimeFormat("es-AR", {
  timeZone: AR_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const dayFormat = new Intl.DateTimeFormat("es-AR", {
  timeZone: AR_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  timeZone: AR_TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Fecha calendario en Argentina, "AAAA-MM-DD" (sirve como clave para agrupar por día). */
const dayKeyFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: AR_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Ej. "18:30". */
export const formatTime = (iso: string): string => timeFormat.format(new Date(iso));

/** Ej. "Jueves 26 de noviembre". */
export const formatDay = (iso: string): string =>
  upperFirst(dayFormat.format(new Date(iso)).replace(",", ""));

/** Ej. "10 de noviembre de 2026". */
export const formatDate = (iso: string): string => dateFormat.format(new Date(iso));

/** Ej. "2026-11-26", según el día en Argentina. */
export const dayKey = (iso: string): string => dayKeyFormat.format(new Date(iso));
