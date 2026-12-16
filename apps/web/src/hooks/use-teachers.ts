"use client";

/**
 * Hooks de TanStack Query para la búsqueda y el perfil público de profesores (FE-05).
 * Usan `GET /teachers` y `GET /teachers/:teacherId` (ver docs/ARCHITECTURE.md §7).
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  ClassType,
  ModalityFilter,
  TeacherProfileDto,
  TeacherSearchResponse,
  TeacherSort,
} from "@estudioya/shared";
import { api } from "@/lib/api";

/** Parámetros de `GET /teachers` que usa la web. Precios en centavos, como los espera la API. */
export interface TeacherSearchParams {
  q?: string;
  facultyId?: string;
  subjectId?: string;
  classType?: ClassType;
  modality?: ModalityFilter;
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
