import { z } from 'zod';
import { CLASS_TYPES, type ClassType } from '../constants';

/**
 * Agenda semanal del profesor (BE-01, D-07). Cada bloque es una franja de una "semana tipo"
 * con UNA materia, UN tipo de clase y UNA duración de clase. Todas las clases son virtuales (BR-24). BE-02 la convierte en horarios
 * reservables (`availability_slots`) de las próximas 4 semanas.
 * Las horas son de Argentina (`America/Argentina/Buenos_Aires`), en formato "HH:MM".
 */

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export type Weekday = (typeof WEEKDAYS)[number];
/** 1 = lunes … 7 = domingo (ISO 8601). */
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
};

export const CLASS_DURATIONS_MINUTES = [60, 90, 120] as const;
export type ClassDurationMinutes = (typeof CLASS_DURATIONS_MINUTES)[number];

/** Máximo de alumnos de una clase grupal (provisorio, sin regla de negocio todavía). */
export const MAX_GROUP_STUDENTS = 20;
/** Bloques que puede tener la agenda semanal de un profesor. */
export const MAX_WEEKLY_BLOCKS = 50;

/** "HH:MM" → minutos desde las 00:00. "24:00" = 1440. */
export const timeToMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return h! * 60 + m!;
};
/** Minutos desde las 00:00 → "HH:MM". */
export const minutesToTime = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Horas en punto o y media. El fin puede ser "24:00" (medianoche). */
const START_TIME = /^([01]\d|2[0-3]):(00|30)$/;
const END_TIME = /^(([01]\d|2[0-3]):(00|30)|24:00)$/;
const startTimeSchema = z
  .string()
  .regex(START_TIME, 'Usá el formato HH:MM, en punto o y media (ej. 18:00 o 18:30)');
const endTimeSchema = z
  .string()
  .regex(END_TIME, 'Usá el formato HH:MM, en punto o y media (ej. 20:00 o 24:00)');
/** Zod corre los refinamientos aunque un campo sea inválido: las reglas de horario solo se aplican con horas válidas. */
const hasValidTimes = (b: { startTime: string; endTime: string }) =>
  START_TIME.test(b.startTime) && END_TIME.test(b.endTime);

const blockShape = z
  .object({
    weekday: z.union(
      [
        z.literal(1),
        z.literal(2),
        z.literal(3),
        z.literal(4),
        z.literal(5),
        z.literal(6),
        z.literal(7),
      ],
      {
        errorMap: () => ({ message: 'El día va de 1 (lunes) a 7 (domingo)' }),
      },
    ),
    startTime: startTimeSchema,
    endTime: endTimeSchema,
    subjectId: z.string().uuid(),
    classType: z.enum(CLASS_TYPES),
    classDurationMinutes: z
      .union([z.literal(60), z.literal(90), z.literal(120)], {
        errorMap: () => ({ message: 'La clase dura 60, 90 o 120 minutos' }),
      })
      .default(60),
    /** Solo en grupales. En individuales se fija en 1. */
    minStudents: z.number().int().min(1).max(MAX_GROUP_STUDENTS).optional(),
    maxStudents: z.number().int().min(1).max(MAX_GROUP_STUDENTS).optional(),
    /** Link de videollamada (D-03). Obligatorio: todas las clases son virtuales (BR-24). */
    meetingUrl: z
      .string()
      .trim()
      .url('Pegá el link completo (https://…)')
      .max(500)
      .refine((u) => u.startsWith('https://'), 'El link tiene que empezar con https://')
      // Es obligatorio, pero se exige en checkBlock: si faltara acá, Zod cortaría antes de
      // marcar los demás errores del bloque y el formulario los mostraría de a uno.
      .optional(),
  })
  .strict('Un bloque no lleva modalidad ni lugar: todas las clases son virtuales (BR-24).');

type BlockShape = z.infer<typeof blockShape>;

/** Reglas que cruzan campos de un bloque (mismas que los CHECK de la base). */
function checkBlock(b: BlockShape, ctx: z.RefinementCtx, prefix: (string | number)[] = []) {
  const issue = (field: string, message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [...prefix, field], message });

  const start = timeToMinutes(b.startTime);
  const end = timeToMinutes(b.endTime);
  if (!hasValidTimes(b) || ![60, 90, 120].includes(b.classDurationMinutes)) {
    // El error de formato ya lo marcó el campo; no se suma otro calculado con datos inválidos.
  } else if (end <= start) {
    issue('endTime', 'El fin tiene que ser después del inicio');
  } else if ((end - start) % b.classDurationMinutes !== 0) {
    issue(
      'endTime',
      `El bloque dura ${end - start} min y no se puede partir en clases de ${b.classDurationMinutes} min`,
    );
  }

  if (!b.meetingUrl) issue('meetingUrl', 'Pegá el link de la videollamada');

  if (b.classType === 'INDIVIDUAL') {
    if ((b.minStudents ?? 1) !== 1 || (b.maxStudents ?? 1) !== 1) {
      issue('maxStudents', 'Una clase individual es para un solo alumno');
    }
  } else {
    if (b.maxStudents === undefined) issue('maxStudents', 'Indicá el máximo de alumnos');
    else if (b.maxStudents < 2) issue('maxStudents', 'Una clase grupal es para 2 alumnos o más');
    else if ((b.minStudents ?? 1) > b.maxStudents) {
      issue('minStudents', 'El mínimo no puede ser mayor que el máximo');
    }
  }
}

/** `POST /teachers/me/weekly-availability` y `PUT …/:blockId`: un bloque. */
export const weeklyAvailabilityBlockSchema = blockShape.superRefine((b, ctx) => checkBlock(b, ctx));
export type WeeklyAvailabilityBlockInput = z.infer<typeof weeklyAvailabilityBlockSchema>;

/** Rango en minutos de un bloque, para detectar solapamientos. */
const rangeOf = (b: { weekday: number; startTime: string; endTime: string }) => ({
  weekday: b.weekday,
  start: timeToMinutes(b.startTime),
  end: timeToMinutes(b.endTime),
});

/** Índices de los bloques que se pisan con otro del mismo día. */
export function findOverlappingBlocks(
  blocks: { weekday: number; startTime: string; endTime: string }[],
): number[] {
  const ranges = blocks.map(rangeOf);
  const overlapping = new Set<number>();
  for (let i = 0; i < ranges.length; i++) {
    for (let j = i + 1; j < ranges.length; j++) {
      const a = ranges[i]!;
      const b = ranges[j]!;
      if (a.weekday === b.weekday && a.start < b.end && b.start < a.end) overlapping.add(j);
    }
  }
  return [...overlapping].sort((x, y) => x - y);
}

/** `PUT /teachers/me/weekly-availability`: reemplaza la agenda completa (botón "Guardar agenda"). */
export const weeklyAvailabilitySchema = z
  .object({
    blocks: z
      .array(blockShape)
      .max(MAX_WEEKLY_BLOCKS, `Hasta ${MAX_WEEKLY_BLOCKS} bloques por semana`),
  })
  .strict()
  .superRefine((v, ctx) => {
    v.blocks.forEach((b, i) => checkBlock(b, ctx, ['blocks', i]));
    const valid = v.blocks.map((b, i) => ({ b, i })).filter(({ b }) => hasValidTimes(b));
    for (const k of findOverlappingBlocks(valid.map(({ b }) => b))) {
      const i = valid[k]!.i;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['blocks', i, 'startTime'],
        message: 'Se pisa con otro bloque del mismo día',
      });
    }
  });
export type WeeklyAvailabilityInput = z.infer<typeof weeklyAvailabilitySchema>;

// ───────────── Respuestas de la API ─────────────

export interface WeeklyAvailabilityBlockDto {
  id: string;
  weekday: Weekday;
  startTime: string;
  endTime: string;
  subjectId: string;
  subjectName: string;
  classType: ClassType;
  classDurationMinutes: ClassDurationMinutes;
  minStudents: number;
  maxStudents: number;
  meetingUrl: string;
  /** Clases que salen de este bloque cada semana: (fin − inicio) / duración. */
  classesPerWeek: number;
}

export interface WeeklyAvailabilityDto {
  /** Zona horaria de las horas de los bloques. */
  timeZone: 'America/Argentina/Buenos_Aires';
  blocks: WeeklyAvailabilityBlockDto[];
  /** Total de clases por semana sumando todos los bloques. */
  classesPerWeek: number;
}
