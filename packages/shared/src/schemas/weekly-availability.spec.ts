import { describe, expect, it } from 'vitest';
import {
  findOverlappingBlocks,
  minutesToTime,
  timeToMinutes,
  weeklyAvailabilityBlockSchema,
  weeklyAvailabilitySchema,
} from './weekly-availability';

const SUBJECT = '8dfecd16-86a8-4a76-9ff6-42a9bae810d6';
const online = {
  weekday: 1,
  startTime: '18:00',
  endTime: '20:00',
  subjectId: SUBJECT,
  classType: 'INDIVIDUAL',
  meetingUrl: 'https://meet.google.com/abc-defg-hij',
};

/** Mensajes de error por campo, para comparar fácil. */
const errorsOf = (
  schema: {
    safeParse: (v: unknown) => {
      success: boolean;
      error?: { issues: { path: (string | number)[]; message: string }[] };
    };
  },
  value: unknown,
) => {
  const r = schema.safeParse(value);
  return r.success ? [] : r.error!.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('timeToMinutes / minutesToTime', () => {
  it('convierte en los dos sentidos, incluida la medianoche como fin', () => {
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('18:30')).toBe(1110);
    expect(timeToMinutes('24:00')).toBe(1440);
    expect(minutesToTime(1110)).toBe('18:30');
    expect(minutesToTime(1440)).toBe('24:00');
  });
});

describe('weeklyAvailabilityBlockSchema', () => {
  it('acepta un bloque individual y completa la duración por defecto (60 min)', () => {
    const r = weeklyAvailabilityBlockSchema.parse(online);
    expect(r.classDurationMinutes).toBe(60);
  });

  it('acepta un bloque grupal hasta medianoche con clases de 90 min', () => {
    const r = weeklyAvailabilityBlockSchema.safeParse({
      weekday: 6,
      startTime: '21:00',
      endTime: '24:00',
      subjectId: SUBJECT,
      classType: 'GROUP',
      classDurationMinutes: 90,
      minStudents: 2,
      maxStudents: 6,
      meetingUrl: 'https://zoom.us/j/123',
    });
    expect(r.success).toBe(true);
  });

  it('rechaza horas que no son en punto o y media, y días fuera de 1..7', () => {
    expect(errorsOf(weeklyAvailabilityBlockSchema, { ...online, startTime: '18:15' })).toEqual([
      'startTime: Usá el formato HH:MM, en punto o y media (ej. 18:00 o 18:30)',
    ]);
    expect(errorsOf(weeklyAvailabilityBlockSchema, { ...online, startTime: '24:00' })).toHaveLength(
      1,
    );
    expect(errorsOf(weeklyAvailabilityBlockSchema, { ...online, weekday: 0 })).toEqual([
      'weekday: El día va de 1 (lunes) a 7 (domingo)',
    ]);
  });

  it('el fin tiene que ser después del inicio', () => {
    expect(errorsOf(weeklyAvailabilityBlockSchema, { ...online, endTime: '18:00' })).toEqual([
      'endTime: El fin tiene que ser después del inicio',
    ]);
  });

  it('el bloque se tiene que poder partir en clases enteras', () => {
    expect(errorsOf(weeklyAvailabilityBlockSchema, { ...online, endTime: '19:30' })).toEqual([
      'endTime: El bloque dura 90 min y no se puede partir en clases de 60 min',
    ]);
    expect(
      weeklyAvailabilityBlockSchema.safeParse({
        ...online,
        endTime: '21:00',
        classDurationMinutes: 90,
      }).success,
    ).toBe(true);
  });

  it('cupos: individual es para 1; grupal necesita máximo de 2 o más y mínimo ≤ máximo', () => {
    expect(errorsOf(weeklyAvailabilityBlockSchema, { ...online, maxStudents: 3 })).toEqual([
      'maxStudents: Una clase individual es para un solo alumno',
    ]);
    const group = { ...online, classType: 'GROUP' };
    expect(errorsOf(weeklyAvailabilityBlockSchema, group)).toEqual([
      'maxStudents: Indicá el máximo de alumnos',
    ]);
    expect(errorsOf(weeklyAvailabilityBlockSchema, { ...group, maxStudents: 1 })).toEqual([
      'maxStudents: Una clase grupal es para 2 alumnos o más',
    ]);
    expect(
      errorsOf(weeklyAvailabilityBlockSchema, { ...group, minStudents: 5, maxStudents: 4 }),
    ).toEqual(['minStudents: El mínimo no puede ser mayor que el máximo']);
  });

  it('exige link de videollamada https (D-03): todas las clases son virtuales (BR-24)', () => {
    const { meetingUrl: _omit, ...noLink } = online;
    expect(errorsOf(weeklyAvailabilityBlockSchema, noLink)).toEqual([
      'meetingUrl: Pegá el link de la videollamada',
    ]);
    expect(
      errorsOf(weeklyAvailabilityBlockSchema, {
        ...online,
        meetingUrl: 'http://meet.google.com/x',
      }),
    ).toEqual(['meetingUrl: El link tiene que empezar con https://']);
  });

  it('no existe la modalidad presencial (BR-24): rechaza modalidad y lugar con un mensaje claro', () => {
    expect(
      errorsOf(weeklyAvailabilityBlockSchema, {
        ...online,
        modality: 'IN_PERSON',
        location: 'Biblioteca',
      }),
    ).toEqual([': Un bloque no lleva modalidad ni lugar: todas las clases son virtuales (BR-24).']);
  });

  it('sin link igual marca los demás errores del bloque (el formulario los muestra todos juntos)', () => {
    const { meetingUrl: _omit, ...noLink } = online;
    expect(
      errorsOf(weeklyAvailabilityBlockSchema, { ...noLink, classDurationMinutes: 90 }),
    ).toEqual([
      'endTime: El bloque dura 120 min y no se puede partir en clases de 90 min',
      'meetingUrl: Pegá el link de la videollamada',
    ]);
  });

  it('rechaza campos desconocidos (por ejemplo un precio: sale de las materias del profesor)', () => {
    expect(weeklyAvailabilityBlockSchema.safeParse({ ...online, priceCents: 1 }).success).toBe(
      false,
    );
  });
});

describe('findOverlappingBlocks y weeklyAvailabilitySchema', () => {
  it('detecta bloques que se pisan el mismo día; los que se tocan no se pisan', () => {
    const blocks = [
      { weekday: 1, startTime: '18:00', endTime: '20:00' },
      { weekday: 1, startTime: '20:00', endTime: '22:00' }, // se toca: ok
      { weekday: 1, startTime: '19:00', endTime: '21:00' }, // se pisa con los dos
      { weekday: 2, startTime: '18:00', endTime: '20:00' }, // otro día: ok
    ];
    expect(findOverlappingBlocks(blocks)).toEqual([2]);
  });

  it('marca el error en el bloque que se pisa y en los campos de cada bloque', () => {
    const errors = errorsOf(weeklyAvailabilitySchema, {
      blocks: [
        online,
        { ...online, startTime: '19:00', endTime: '21:00' },
        { ...online, weekday: 2, endTime: '18:00' },
      ],
    });
    expect(errors).toEqual([
      'blocks.2.endTime: El fin tiene que ser después del inicio',
      'blocks.1.startTime: Se pisa con otro bloque del mismo día',
    ]);
  });

  it('acepta una agenda vacía (el profesor borra toda su semana)', () => {
    expect(weeklyAvailabilitySchema.safeParse({ blocks: [] }).success).toBe(true);
  });
});
