"use client";

/**
 * Hooks de TanStack Query para la búsqueda (FE-05) y el perfil público de profesores (FE-06).
 * Usan `GET /teachers`, `GET /teachers/:teacherId`, `GET /teachers/:teacherId/reviews` y
 * `GET /teachers/:teacherId/availability` (ver docs/ARCHITECTURE.md §7).
 */
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  TEACHER_REVIEWS_PAGE_SIZE,
  type ClassType,
  type TeacherAvailabilityDto,
  type TeacherProfileDto,
  type TeacherReviewsResponse,
  type TeacherSearchResponse,
  type TeacherSort,
} from "@estudioya/shared";
import { api } from "@/lib/api";

/** Parámetros de `GET /teachers` que usa la web. Precios en centavos, como los espera la API. */
export interface TeacherSearchParams {
  q?: string;
  facultyId?: string;
  subjectId?: string;
  classType?: ClassType;
  minPrice?: number;
  maxPrice?: number;
  sort?: TeacherSort;
  page?: number;
}

export const TEACHERS_PAGE_SIZE = 12;

/** Los resultados cambian poco de un minuto a otro: 30 s evita repetir la misma búsqueda al volver atrás. */
const SEARCH_STALE_TIME = 30_000;

export function useTeacherSearch(params: TeacherSearchParams) {
  return useQuery<TeacherSearchResponse>({
    queryKey: ["teachers", "search", params],
    queryFn: ({ signal }) =>
      api.get<TeacherSearchResponse>("/teachers", {
        query: { ...params, pageSize: TEACHERS_PAGE_SIZE },
        signal,
      }),
    // Mientras llega la búsqueda nueva se siguen mostrando los resultados anteriores (sin parpadeo).
    placeholderData: keepPreviousData,
    staleTime: SEARCH_STALE_TIME,
  });
}

export function useTeacherProfile(teacherId: string) {
  return useQuery<TeacherProfileDto>({
    queryKey: ["teachers", "profile", teacherId],
    queryFn: ({ signal }) => api.get<TeacherProfileDto>(`/teachers/${teacherId}`, { signal }),
  });
}

/** Reseñas del perfil, de a 10. "Ver más reseñas" pide la página siguiente (`fetchNextPage`). */
export function useTeacherReviews(teacherId: string) {
  return useInfiniteQuery({
    queryKey: ["teachers", "reviews", teacherId],
    queryFn: ({ pageParam, signal }) =>
      api.get<TeacherReviewsResponse>(`/teachers/${teacherId}/reviews`, {
        query: { page: pageParam, pageSize: TEACHER_REVIEWS_PAGE_SIZE },
        signal,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
  });
}

/**
 * Horarios reservables de las próximas 4 semanas (lo que la API da por defecto). Se vuelven a
 * pedir al volver a la pestaña: un horario puede llenarse o pasar el corte de 2 h (BR-06).
 */
export function useTeacherAvailability(teacherId: string) {
  return useQuery<TeacherAvailabilityDto>({
    queryKey: ["teachers", "availability", teacherId],
    queryFn: ({ signal }) =>
      api.get<TeacherAvailabilityDto>(`/teachers/${teacherId}/availability`, { signal }),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}
