"use client";

/**
 * Hooks de TanStack Query para las reservas del alumno (FE-10). Usan `/bookings` (BE-04 y BE-08,
 * ver docs/ARCHITECTURE.md §7): reservar, mis reservas, detalle, "Ya transferí" y cancelar.
 */
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { BookingDto, Paginated } from "@estudioya/shared";
import { api } from "@/lib/api";

export const MY_BOOKINGS_PAGE_SIZE = 10;
export type BookingsTab = "upcoming" | "past";

const BASE_KEY = ["bookings"] as const;
const listKey = (when: BookingsTab) => [...BASE_KEY, "list", "student", when] as const;
const detailKey = (id: string) => [...BASE_KEY, "detail", id] as const;

/** Estados en los que la reserva puede cambiar sin que el alumno haga nada (vence o el profe confirma). */
const WAITING = new Set<BookingDto["status"]>(["PENDING_PAYMENT", "PAYMENT_REPORTED"]);
const WAITING_REFETCH_MS = 30_000;

/** Después de cualquier cambio: listas, detalle y horarios del profesor (un lugar se ocupó o se liberó). */
function refreshAfterChange(qc: QueryClient, booking: BookingDto) {
  qc.setQueryData(detailKey(booking.id), booking);
  void qc.invalidateQueries({ queryKey: [...BASE_KEY, "list"] });
  void qc.invalidateQueries({ queryKey: ["teachers", "availability", booking.teacher.id] });
}

/** Mis reservas como alumno, de a 10. "Ver más" pide la página siguiente. */
export function useMyBookings(when: BookingsTab) {
  return useInfiniteQuery({
    queryKey: listKey(when),
    queryFn: ({ pageParam, signal }) =>
      api.get<Paginated<BookingDto>>("/bookings", {
        query: { role: "student", when, page: pageParam, pageSize: MY_BOOKINGS_PAGE_SIZE },
        signal,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    refetchOnWindowFocus: true,
  });
}

/**
 * Una reserva. Mientras espera el pago o la confirmación se vuelve a pedir cada 30 s y al volver a
 * la pestaña, así el alumno ve cuando el profe confirma o cuando vence sin recargar.
 */
export function useBooking(id: string) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: ({ signal }) => api.get<BookingDto>(`/bookings/${id}`, { signal }),
    refetchInterval: (query) =>
      query.state.data && WAITING.has(query.state.data.status) ? WAITING_REFETCH_MS : false,
    refetchOnWindowFocus: true,
  });
}

/** `POST /bookings`: reserva un horario y queda esperando la transferencia. */
export function useCreateBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (slotId: string) => api.post<BookingDto>("/bookings", { slotId }),
    onSuccess: (booking) => refreshAfterChange(qc, booking),
  });
}

/** `POST /bookings/:id/payment-report`: "Ya transferí", con comprobante opcional. */
export function useReportPayment(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File | null) => {
      const body = new FormData();
      if (file) body.append("file", file);
      return api.post<BookingDto>(`/bookings/${id}/payment-report`, body);
    },
    onSuccess: (booking) => refreshAfterChange(qc, booking),
  });
}

/** `POST /bookings/:id/cancel`. El motivo es opcional para el alumno. */
export function useCancelBooking(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      api.post<BookingDto>(`/bookings/${id}/cancel`, reason ? { reason } : undefined),
    onSuccess: (booking) => refreshAfterChange(qc, booking),
  });
}
