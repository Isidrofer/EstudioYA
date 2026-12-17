"use client";

/**
 * Hooks de TanStack Query para "Mi perfil de profesor" (FE-21). Usan `/teachers/me` (BE-13, ver
 * docs/ARCHITECTURE.md §7): perfil propio, bio y consultas posclase, materias y precios, y foto.
 * Cada cambio devuelve el perfil completo, que reemplaza al de la cache; además se invalidan las
 * consultas públicas del profe (perfil, búsqueda, horarios), que muestran los mismos datos.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type {
  TeacherOwnProfileDto,
  TeacherProfileUpdateInput,
  TeacherSubjectPricesInput,
} from "@estudioya/shared";
import { api } from "@/lib/api";

export const MY_TEACHER_PROFILE_KEY = ["teachers", "me"] as const;

/** Lo público del profe cambió: se refresca lo que lo muestra (búsqueda, perfil y horarios). */
function refreshPublic(qc: QueryClient, profile: TeacherOwnProfileDto | undefined) {
  void qc.invalidateQueries({ queryKey: ["teachers", "search"] });
  if (!profile) return;
  void qc.invalidateQueries({ queryKey: ["teachers", "profile", profile.id] });
  void qc.invalidateQueries({ queryKey: ["teachers", "availability", profile.id] });
}

/**
 * `GET /teachers/me`. La API responde `404` si el usuario no tiene perfil de profesor y `409` si la
 * solicitud todavía no fue aprobada: no se reintenta, la pantalla lo explica.
 */
export function useMyTeacherProfile() {
  return useQuery({
    queryKey: MY_TEACHER_PROFILE_KEY,
    queryFn: ({ signal }) => api.get<TeacherOwnProfileDto>("/teachers/me", { signal }),
    retry: false,
  });
}

function useProfileMutation<TVars>(request: (vars: TVars) => Promise<TeacherOwnProfileDto>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (profile) => {
      qc.setQueryData(MY_TEACHER_PROFILE_KEY, profile);
      refreshPublic(qc, profile);
    },
  });
}

/** `PATCH /teachers/me`: bio y "Acepto consultas posclase". Solo se mandan los campos que cambiaron. */
export const useUpdateTeacherProfile = () =>
  useProfileMutation((input: TeacherProfileUpdateInput) =>
    api.patch<TeacherOwnProfileDto>("/teachers/me", input),
  );

/** `PUT /teachers/me/subjects/:id`: agrega la materia o reemplaza sus precios. */
export const useSaveSubjectPrices = () =>
  useProfileMutation(
    ({ subjectId, input }: { subjectId: string; input: TeacherSubjectPricesInput }) =>
      api.put<TeacherOwnProfileDto>(`/teachers/me/subjects/${subjectId}`, input),
  );

/** `DELETE /teachers/me/subjects/:id`: deja de dictar la materia. */
export const useRemoveSubject = () =>
  useProfileMutation((subjectId: string) =>
    api.delete<TeacherOwnProfileDto>(`/teachers/me/subjects/${subjectId}`),
  );

/** `POST /teachers/me/avatar`: sube o reemplaza la foto (JPG o PNG, hasta 2 MB). */
export const useUploadAvatar = () =>
  useProfileMutation((file: File) => {
    const body = new FormData();
    body.append("file", file);
    return api.post<TeacherOwnProfileDto>("/teachers/me/avatar", body);
  });

/** `DELETE /teachers/me/avatar` (responde `204`): la foto se quita del perfil en la cache. */
export function useDeleteAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete<void>("/teachers/me/avatar"),
    onSuccess: () => {
      const profile = qc.getQueryData<TeacherOwnProfileDto>(MY_TEACHER_PROFILE_KEY);
      if (profile) qc.setQueryData(MY_TEACHER_PROFILE_KEY, { ...profile, avatarUrl: null });
      refreshPublic(qc, profile);
    },
  });
}
