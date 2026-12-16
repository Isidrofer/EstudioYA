"use client";

/**
 * Hooks de TanStack Query para el panel de administración (FE-08): revisión de solicitudes de
 * profesores. Usan `/admin/teacher-applications` (ver docs/ARCHITECTURE.md §7, solo `ADMIN`).
 */
import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  AdminApplicationDetailDto,
  AdminApplicationSummaryDto,
  Paginated,
  TeacherStatus,
  VerificationDocumentDto,
} from "@estudioya/shared";
import { api, apiDownload } from "@/lib/api";

/** Estados que tienen pestaña en el panel. Los borradores (`DRAFT`) no se revisan. */
export const REVIEW_TABS = [
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const satisfies readonly TeacherStatus[];
export type ReviewTab = (typeof REVIEW_TABS)[number];

export const ADMIN_APPLICATIONS_PAGE_SIZE = 20;

const BASE_KEY = ["admin", "teacher-applications"] as const;
const listKey = (status: ReviewTab, page: number) => [...BASE_KEY, "list", status, page] as const;
const countKey = (status: ReviewTab) => [...BASE_KEY, "count", status] as const;
const detailKey = (id: string) => [...BASE_KEY, "detail", id] as const;

type ApplicationsPage = Paginated<AdminApplicationSummaryDto>;

const fetchPage = (status: ReviewTab, page: number, pageSize: number, signal?: AbortSignal) =>
  api.get<ApplicationsPage>("/admin/teacher-applications", {
    query: { status, page, pageSize },
    signal,
  });

/** Solicitudes de un estado, de la más antigua a la más nueva (así las devuelve la API). */
export function useAdminApplications(status: ReviewTab, page: number) {
  return useQuery({
    queryKey: listKey(status, page),
    queryFn: ({ signal }) => fetchPage(status, page, ADMIN_APPLICATIONS_PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });
}

/** Cantidad por estado, para los contadores de las pestañas (pide una sola fila de cada uno). */
export function useAdminApplicationCounts(): Partial<Record<ReviewTab, number>> {
  const results = useQueries({
    queries: REVIEW_TABS.map((status) => ({
      queryKey: countKey(status),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchPage(status, 1, 1, signal),
    })),
  });
  return Object.fromEntries(
    REVIEW_TABS.flatMap((status, i) => {
      const total = results[i]?.data?.meta.total;
      return total === undefined ? [] : [[status, total]];
    }),
  );
}

export function useAdminApplication(id: string | null) {
  return useQuery({
    queryKey: detailKey(id ?? ""),
    queryFn: ({ signal }) =>
      api.get<AdminApplicationDetailDto>(`/admin/teacher-applications/${id}`, { signal }),
    enabled: id !== null,
  });
}

/**
 * Después de aprobar o rechazar: el detalle se actualiza con la respuesta y las listas y contadores
 * se vuelven a pedir (la solicitud cambia de pestaña). También ante un `409`, porque significa que
 * otro admin ya la revisó y lo que se ve está desactualizado.
 */
function useReviewMutation<V>(
  id: string,
  request: (vars: V) => Promise<AdminApplicationDetailDto>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (detail) => queryClient.setQueryData(detailKey(id), detail),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [...BASE_KEY, "list"] }),
        queryClient.invalidateQueries({ queryKey: [...BASE_KEY, "count"] }),
        queryClient.invalidateQueries({ queryKey: detailKey(id) }),
      ]),
  });
}

/** Aprueba (solo desde `PENDING`): el usuario pasa a `TEACHER` y aparece en las búsquedas. */
export function useApproveApplication(id: string) {
  return useReviewMutation<void>(id, () =>
    api.post<AdminApplicationDetailDto>(`/admin/teacher-applications/${id}/approve`),
  );
}

/** Rechaza con motivo (solo desde `PENDING`). El motivo lo ve el aspirante. */
export function useRejectApplication(id: string) {
  return useReviewMutation<string>(id, (reason) =>
    api.post<AdminApplicationDetailDto>(`/admin/teacher-applications/${id}/reject`, { reason }),
  );
}

/** Baja un documento y lo guarda con su nombre original. */
export function useDownloadDocument(applicationId: string) {
  return useMutation({
    mutationFn: async (doc: VerificationDocumentDto) => {
      const blob = await apiDownload(
        `/admin/teacher-applications/${applicationId}/documents/${doc.id}`,
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = doc.originalName;
      document.body.append(link);
      link.click();
      link.remove();
      // Se libera en el próximo ciclo: algunos navegadores todavía están leyendo la URL al volver de click().
      setTimeout(() => URL.revokeObjectURL(url), 0);
    },
  });
}
