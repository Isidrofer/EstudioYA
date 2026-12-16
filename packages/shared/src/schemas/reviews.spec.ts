import { describe, expect, it } from 'vitest';
import { reviewAuthorName, TEACHER_REVIEWS_PAGE_SIZE, teacherReviewsQuerySchema } from './reviews';

describe('teacherReviewsQuerySchema', () => {
  it('sin parámetros pide la primera página de a 10', () => {
    expect(teacherReviewsQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: TEACHER_REVIEWS_PAGE_SIZE,
    });
  });

  it('convierte la paginación de la query string a número', () => {
    expect(teacherReviewsQuerySchema.parse({ page: '3', pageSize: '5' })).toEqual({
      page: 3,
      pageSize: 5,
    });
  });

  it.each([{ page: '0' }, { pageSize: '51' }, { sort: 'rating' }])('rechaza %o', (query) => {
    expect(teacherReviewsQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('reviewAuthorName', () => {
  it('muestra el nombre y la inicial del apellido', () => {
    expect(reviewAuthorName('Juan', 'pérez')).toBe('Juan P.');
  });

  it('sin apellido muestra solo el nombre', () => {
    expect(reviewAuthorName(' Juan ', '  ')).toBe('Juan');
  });
});
