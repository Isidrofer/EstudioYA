import { describe, expect, it } from 'vitest';
import { TEACHER_SEARCH_Q_MAX, teacherSearchSchema } from './teacher-search';

describe('teacherSearchSchema', () => {
  it('sin parámetros usa orden y paginación por defecto', () => {
    expect(teacherSearchSchema.parse({})).toEqual({ sort: 'recommended', page: 1, pageSize: 20 });
  });

  it('quita los espacios del texto libre', () => {
    expect(teacherSearchSchema.parse({ q: '  ana garcía ' }).q).toBe('ana garcía');
  });

  it.each(['', '   ', 'x'.repeat(TEACHER_SEARCH_Q_MAX + 1)])('rechaza q = "%s"', (q) => {
    expect(teacherSearchSchema.safeParse({ q }).success).toBe(false);
  });

  it.each(['ONLINE', 'IN_PERSON', 'BOTH'])('acepta la modalidad %s', (modality) => {
    expect(teacherSearchSchema.parse({ modality }).modality).toBe(modality);
  });

  it('rechaza una modalidad desconocida', () => {
    expect(teacherSearchSchema.safeParse({ modality: 'HYBRID' }).success).toBe(false);
  });

  it('convierte los precios de la query string a número', () => {
    const parsed = teacherSearchSchema.parse({ minPrice: '800000', maxPrice: '1500000' });
    expect(parsed).toMatchObject({ minPrice: 800000, maxPrice: 1500000 });
  });

  it('rechaza un mínimo mayor que el máximo', () => {
    const result = teacherSearchSchema.safeParse({ minPrice: '2000000', maxPrice: '1000000' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['minPrice']);
  });
});
