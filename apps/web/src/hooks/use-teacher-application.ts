"use client";

/**
 * Hooks de TanStack Query para la solicitud "Quiero ser profesor" (FE-07).
 * Usan los endpoints `/teacher-applications/me` (ver docs/ARCHITECTURE.md §6).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  DocumentKind,
  TeacherApplicationDto,
  TeacherApplicationInput,
  VerificationDocumentDto,
} from "@estudioya/shared";
import { api, isApiError } from "@/lib/api";

export const TEACHER_APPLICATION_QUERY_KEY = ["teacher-applications", "me"] as const;

/** Devuelve `null` si el usuario todavía no inició una solicitud (la API responde `404`). */
async function fetchMyApplication(): Promise<TeacherApplicationDto | null> {
  try {
    return await api.get<TeacherApplicationDto>("/teacher-applications/me");
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
}

export function useMyTeacherApplication(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: TEACHER_APPLICATION_QUERY_KEY,
    queryFn: fetchMyApplication,
    enabled: options?.enabled ?? true,
  });
}

/** Crea o reemplaza los datos de la solicitud (`PUT`). La respuesta actualiza la cache. */
export function useSaveTeacherApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TeacherApplicationInput) =>
      api.put<TeacherApplicationDto>("/teacher-applications/me", input),
    onSuccess: (application) =>
      queryClient.setQueryData(TEACHER_APPLICATION_QUERY_KEY, application),
  });
}

/** Sube un certificado o título. El nuevo reemplaza al anterior del mismo tipo. */
export function useUploadTeacherDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, file }: { kind: DocumentKind; file: File }) => {
      const form = new FormData();
      form.append("kind", kind);
      form.append("file", file);
      return api.post<VerificationDocumentDto>("/teacher-applications/me/documents", form);
    },
    // Se vuelve a pedir la solicitud para tener `missingDocuments` actualizado.
    onSettled: () => queryClient.invalidateQueries({ queryKey: TEACHER_APPLICATION_QUERY_KEY }),
  });
}

export function useDeleteTeacherDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) =>
      api.delete(`/teacher-applications/me/documents/${documentId}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: TEACHER_APPLICATION_QUERY_KEY }),
  });
}

/** Envía la solicitud a revisión del administrador (pasa a `PENDING`). */
export function useSubmitTeacherApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<TeacherApplicationDto>("/teacher-applications/me/submit"),
    onSuccess: (application) =>
      queryClient.setQueryData(TEACHER_APPLICATION_QUERY_KEY, application),
  });
}
