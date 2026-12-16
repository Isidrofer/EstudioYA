import type { ClassType } from '@estudioya/shared';
import { addDays, localDate, zonedToUtc } from '../../common/time-zone';

/**
 * Lógica pura de BE-02 (sin base de datos, testeable):
 * 1. `planAgendaSlots`: qué horarios tendría que haber según la agenda semanal.
 * 2. `diffAgendaSlots`: qué crear, actualizar, borrar o cancelar comparando con los que ya existen.
 */

export interface AgendaBlock {
  weekday: number;
  startMinute: number;
  endMinute: number;
  subjectId: string;
  classType: ClassType;
  classDurationMinutes: number;
  minStudents: number;
  maxStudents: number;
  meetingUrl: string;
}

/** Precios vigentes del profesor por materia (centavos por hora; el grupal es por alumno). */
export type PriceList = Map<
  string,
  { individualPriceCents: number | null; groupPriceCents: number | null }
>;

export interface PlannedSlot {
  subjectId: string;
  classType: ClassType;
  startsAt: Date;
  endsAt: Date;
  priceCents: number;
  minStudents: number;
  maxStudents: number;
  meetingUrl: string;
}

/**
 * Parte cada bloque en clases seguidas para cada día del horizonte (desde hoy, en hora local) y
 * convierte a UTC. Solo devuelve clases que empiezan después de `now`. Si la materia ya no tiene
 * precio para ese tipo de clase, el bloque se ignora (BE-01 no deja llegar a ese estado).
 */
export function planAgendaSlots(
  blocks: AgendaBlock[],
  prices: PriceList,
  opts: { now: Date; days: number; timeZone: string },
): PlannedSlot[] {
  const today = localDate(opts.now, opts.timeZone);
  const planned: PlannedSlot[] = [];
  for (let i = 0; i < opts.days; i++) {
    const day = addDays(today, i);
    for (const b of blocks) {
      if (b.weekday !== day.isoWeekday) continue;
      const price = prices.get(b.subjectId);
      const priceCents =
        b.classType === 'INDIVIDUAL' ? price?.individualPriceCents : price?.groupPriceCents;
      if (priceCents == null) continue;
      for (
        let m = b.startMinute;
        m + b.classDurationMinutes <= b.endMinute;
        m += b.classDurationMinutes
      ) {
        const startsAt = zonedToUtc(day, m, opts.timeZone);
        if (startsAt <= opts.now) continue;
        planned.push({
          subjectId: b.subjectId,
          classType: b.classType,
          startsAt,
          endsAt: zonedToUtc(day, m + b.classDurationMinutes, opts.timeZone),
          priceCents,
          minStudents: b.minStudents,
          maxStudents: b.maxStudents,
          meetingUrl: b.meetingUrl,
        });
      }
    }
  }
  return planned.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

export interface ExistingSlot extends PlannedSlot {
  id: string;
  /** Reservas activas (PENDING_PAYMENT, PAYMENT_REPORTED, CONFIRMED). */
  activeBookings: number;
  /** Todas las reservas, incluidas canceladas, vencidas o rechazadas. */
  totalBookings: number;
}

export interface SlotDiff {
  create: PlannedSlot[];
  update: {
    id: string;
    data: Partial<Pick<PlannedSlot, 'priceCents' | 'minStudents' | 'maxStudents' | 'meetingUrl'>>;
  }[];
  /** Sin ninguna reserva: se borran. */
  remove: string[];
  /** Ya no están en la agenda y solo tienen reservas inactivas: pasan a CANCELLED (no se pueden borrar). */
  cancel: string[];
  /** Ya no están en la agenda pero tienen reservas activas: se dejan; el profesor decide si cancelar. */
  keptWithBookings: ExistingSlot[];
  /** Clases de la agenda que no se crean porque se pisan con un horario que se dejó o con uno cargado a mano. */
  skipped: PlannedSlot[];
}

/** Misma clase = mismo horario, materia y tipo. Precio, cupos y link se pueden actualizar. */
const keyOf = (s: Pick<PlannedSlot, 'startsAt' | 'endsAt' | 'subjectId' | 'classType'>) =>
  `${s.startsAt.toISOString()}|${s.endsAt.toISOString()}|${s.subjectId}|${s.classType}`;

const overlaps = (a: { startsAt: Date; endsAt: Date }, b: { startsAt: Date; endsAt: Date }) =>
  a.startsAt < b.endsAt && b.startsAt < a.endsAt;

/**
 * Compara los horarios generados que ya existen (a futuro, abiertos) con los planificados.
 * `blocked`: otros horarios abiertos del profesor que la sincronización no toca (cargados a mano).
 */
export function diffAgendaSlots(
  existing: ExistingSlot[],
  planned: PlannedSlot[],
  blocked: { startsAt: Date; endsAt: Date }[] = [],
): SlotDiff {
  const wanted = new Map(planned.map((p) => [keyOf(p), p]));
  const diff: SlotDiff = {
    create: [],
    update: [],
    remove: [],
    cancel: [],
    keptWithBookings: [],
    skipped: [],
  };
  const kept: { startsAt: Date; endsAt: Date }[] = [];

  for (const slot of existing) {
    const target = wanted.get(keyOf(slot));
    if (target) {
      wanted.delete(keyOf(slot));
      kept.push(slot);
      // Con reservas activas solo cambia el link: precio y cupos ya los aceptó el alumno.
      const data: SlotDiff['update'][number]['data'] = {};
      if (slot.meetingUrl !== target.meetingUrl) data.meetingUrl = target.meetingUrl;
      if (slot.activeBookings === 0) {
        if (slot.priceCents !== target.priceCents) data.priceCents = target.priceCents;
        if (slot.minStudents !== target.minStudents) data.minStudents = target.minStudents;
        if (slot.maxStudents !== target.maxStudents) data.maxStudents = target.maxStudents;
      }
      if (Object.keys(data).length > 0) diff.update.push({ id: slot.id, data });
    } else if (slot.activeBookings > 0) {
      diff.keptWithBookings.push(slot);
      kept.push(slot);
    } else if (slot.totalBookings > 0) {
      diff.cancel.push(slot.id);
    } else {
      diff.remove.push(slot.id);
    }
  }

  const taken = [...kept, ...blocked];
  for (const p of wanted.values()) {
    if (taken.some((t) => overlaps(t, p))) diff.skipped.push(p);
    else diff.create.push(p);
  }
  diff.create.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return diff;
}
