import { z } from 'zod';
import type { Paginated } from './catalog';

/**
 * Reseñas de un profesor. Las escribe el alumno de una reserva `COMPLETED` (BR-08, BE-09);
 * acá solo está la lectura pública del perfil (FE-06).
 */

/** Reseñas por página en el perfil público (el mockup pagina de a 10). */
export const TEACHER_REVIEWS_PAGE_SIZE = 10;

/** `GET /teachers/:teacherId/reviews`: de la más nueva a la más vieja. */
export const teacherReviewsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(TEACHER_REVIEWS_PAGE_SIZE),
  })
  .strict();
export type TeacherReviewsQuery = z.infer<typeof teacherReviewsQuerySchema>;

/**
 * Una reseña tal como se ve en el perfil público. Del alumno solo va el nombre y la inicial del
 * apellido ("Juan P."): nunca su id, email ni apellido completo.
 */
export interface TeacherReviewDto {
  id: string;
  /** Entero de 1 a 5. */
  rating: number;
  comment: string | null;
  /** Ej. "Juan P.". */
  authorName: string;
  /** Materia de la clase reseñada. */
  subjectName: string;
  createdAt: string;
}

export type TeacherReviewsResponse = Paginated<TeacherReviewDto>;

/** "Juan Pérez" → "Juan P.". Sin apellido, solo el nombre. */
export const reviewAuthorName = (firstName: string, lastName: string): string => {
  const first = firstName.trim();
  const initial = lastName.trim().charAt(0).toUpperCase();
  return initial ? `${first} ${initial}.` : first;
};
