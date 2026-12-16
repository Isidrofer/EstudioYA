import type { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  teacherReviewsQuerySchema,
  teacherSearchSchema,
  type TeacherSearchInput,
} from '@estudioya/shared';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AvatarUrls } from './avatar-urls';
import { TeachersService } from './teachers.service';

const TEACHER_ID = '11111111-1111-4111-8111-111111111111';
const SUBJECT_ID = '22222222-2222-4222-8222-222222222222';
const FACULTY_ID = '33333333-3333-4333-8333-333333333333';

/** Fila tal como la devuelve el segundo `findMany` (datos públicos de la página). */
const publicRow = () => ({
  id: TEACHER_ID,
  type: 'ADVANCED_STUDENT',
  bio: 'Doy clases de análisis matemático desde hace dos años.',
  avatarKey: null,
  careerName: 'Ingeniería en Sistemas',
  graduationYear: null,
  ratingAvg: 0,
  ratingCount: 0,
  minutesTaught: 0,
  cancellationRate: 0,
  user: { firstName: 'Ana', lastName: 'García' },
  faculty: { id: FACULTY_ID, name: 'Ingeniería' },
  subjects: [
    {
      subjectId: SUBJECT_ID,
      individualPriceCents: 1_500_000,
      groupPriceCents: null,
      subject: { name: 'Análisis Matemático I', facultyId: FACULTY_ID },
    },
  ],
});

/** Prisma falso: guarda los argumentos de cada `findMany` y devuelve un solo profesor. */
class FakePrisma {
  calls: Prisma.TeacherProfileFindManyArgs[] = [];

  teacherProfile = {
    findMany: async (args: Prisma.TeacherProfileFindManyArgs) => {
      this.calls.push(args);
      if (this.calls.length === 1) {
        return [
          {
            id: TEACHER_ID,
            rankingScore: 0,
            ratingAvg: 0,
            ratingCount: 0,
            reviewedAt: null,
            createdAt: new Date('2026-01-01T00:00:00Z'),
            subjects: [{ individualPriceCents: 1_500_000, groupPriceCents: null }],
          },
        ];
      }
      return [publicRow()];
    },
  };
}

const avatars = { urlFor: () => null } as unknown as AvatarUrls;

describe('TeachersService.search', () => {
  let prisma: FakePrisma;
  let service: TeachersService;

  const search = (raw: Record<string, unknown>) =>
    service.search(teacherSearchSchema.parse(raw) as TeacherSearchInput);
  /** `where` de la primera consulta (la que filtra). */
  const where = () => prisma.calls[0]!.where as Prisma.TeacherProfileWhereInput;
  const conditions = () => (where().AND ?? []) as Prisma.TeacherProfileWhereInput[];

  beforeEach(() => {
    prisma = new FakePrisma();
    service = new TeachersService(prisma as unknown as PrismaService, avatars);
  });

  it('siempre filtra por profesores aprobados con cuenta activa (BR-11)', async () => {
    await search({ q: 'ana', subjectId: SUBJECT_ID });
    expect(where()).toMatchObject({ status: 'APPROVED', user: { status: 'ACTIVE' } });
  });

  it('sin filtros no agrega condiciones', async () => {
    await search({});
    expect(where().AND).toBeUndefined();
  });

  it('busca cada palabra de q en nombre, apellido o materia, sin distinguir mayúsculas', async () => {
    await search({ q: '  Ana   análisis ' });
    const match = (word: string) => ({ contains: word, mode: 'insensitive' });
    expect(conditions()).toEqual([
      {
        OR: [
          { user: { firstName: match('Ana') } },
          { user: { lastName: match('Ana') } },
          { subjects: { some: { subject: { name: match('Ana') } } } },
        ],
      },
      {
        OR: [
          { user: { firstName: match('análisis') } },
          { user: { lastName: match('análisis') } },
          { subjects: { some: { subject: { name: match('análisis') } } } },
        ],
      },
    ]);
  });

  it('escapa los comodines de LIKE: % y _ se buscan literalmente', async () => {
    await search({ q: '100% a_b c\\d' });
    const contains = conditions().map(
      (c) =>
        (
          (c.OR as Prisma.TeacherProfileWhereInput[])[0]!.user as {
            firstName: { contains: string };
          }
        ).firstName.contains,
    );
    expect(contains).toEqual(['100\\%', 'a\\_b', 'c\\\\d']);
  });

  it('usa como máximo 5 palabras de q', async () => {
    await search({ q: 'a b c d e f g' });
    expect(conditions()).toHaveLength(5);
  });

  it('combina texto, materia y precio en la misma consulta', async () => {
    await search({ q: 'garcía', subjectId: SUBJECT_ID, maxPrice: '2000000' });
    const keys = conditions().map((c) => Object.keys(c)[0]);
    expect(keys).toEqual(['subjects', 'OR']);
  });

  it('devuelve la tarjeta con los datos públicos del profesor', async () => {
    const result = await search({});
    expect(result.data[0]).toMatchObject({
      id: TEACHER_ID,
      firstName: 'Ana',
      faculty: { id: FACULTY_ID, name: 'Ingeniería' },
      subjects: [{ subjectId: SUBJECT_ID, subjectName: 'Análisis Matemático I' }],
    });
    expect(result.meta).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 });
  });
});

/** Prisma falso para las reseñas: un profesor visible (o ninguno) y dos reseñas. */
class FakeReviewsPrisma {
  visible = true;
  findFirstArgs: Prisma.TeacherProfileFindFirstArgs | undefined;
  findManyArgs: Prisma.ReviewFindManyArgs | undefined;

  teacherProfile = {
    findFirst: async (args: Prisma.TeacherProfileFindFirstArgs) => {
      this.findFirstArgs = args;
      return this.visible ? { id: TEACHER_ID } : null;
    },
  };

  review = {
    count: async () => 12,
    findMany: async (args: Prisma.ReviewFindManyArgs) => {
      this.findManyArgs = args;
      return [
        {
          id: 'r2',
          rating: 5,
          comment: 'Explica muy claro.',
          createdAt: new Date('2026-11-10T18:00:00Z'),
          student: { firstName: 'Juan', lastName: 'Pérez' },
          booking: { slot: { subject: { name: 'Análisis Matemático I' } } },
        },
        {
          id: 'r1',
          rating: 4,
          comment: null,
          createdAt: new Date('2026-11-03T20:00:00Z'),
          student: { firstName: 'Camila', lastName: 'Rodríguez' },
          booking: { slot: { subject: { name: 'Álgebra' } } },
        },
      ];
    },
  };

  $transaction = (queries: Promise<unknown>[]) => Promise.all(queries);
}

describe('TeachersService.listReviews', () => {
  let prisma: FakeReviewsPrisma;
  let service: TeachersService;

  const list = (raw: Record<string, unknown> = {}) =>
    service.listReviews(TEACHER_ID, teacherReviewsQuerySchema.parse(raw));

  beforeEach(() => {
    prisma = new FakeReviewsPrisma();
    service = new TeachersService(prisma as unknown as PrismaService, avatars);
  });

  it('solo muestra reseñas de profesores aprobados con cuenta activa (BR-11)', async () => {
    await list();
    expect(prisma.findFirstArgs?.where).toMatchObject({
      id: TEACHER_ID,
      status: 'APPROVED',
      user: { status: 'ACTIVE' },
    });
  });

  it('responde 404 si el profesor no está visible', async () => {
    prisma.visible = false;
    await expect(list()).rejects.toMatchObject({ status: 404 });
  });

  it('ordena de la más nueva a la más vieja y pagina de a 10', async () => {
    await list({ page: '2' });
    expect(prisma.findManyArgs).toMatchObject({
      where: { teacherProfileId: TEACHER_ID },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 10,
      take: 10,
    });
  });

  it('del alumno solo devuelve el nombre y la inicial del apellido', async () => {
    const result = await list();
    expect(result.data).toEqual([
      {
        id: 'r2',
        rating: 5,
        comment: 'Explica muy claro.',
        authorName: 'Juan P.',
        subjectName: 'Análisis Matemático I',
        createdAt: '2026-11-10T18:00:00.000Z',
      },
      {
        id: 'r1',
        rating: 4,
        comment: null,
        authorName: 'Camila R.',
        subjectName: 'Álgebra',
        createdAt: '2026-11-03T20:00:00.000Z',
      },
    ]);
    expect(result.meta).toEqual({ page: 1, pageSize: 10, total: 12, totalPages: 2 });
  });
});
