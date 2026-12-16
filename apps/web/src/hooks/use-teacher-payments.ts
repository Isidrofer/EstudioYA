"use client";

/**
 * Hooks de TanStack Query para el panel de cobros del profesor (FE-19). Usan
 * `GET/PUT /teachers/me/payment-info` (BE-13) y, de `/bookings` (BE-04, BE-08), la lista como
 * profesor (`role=teacher`), confirmar, rechazar, marcar la devolución y bajar el comprobante.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  BookingDto,
  BookingStatus,
  Paginated,
  RejectBookingInput,
  TeacherPaymentInfoDto,
  TeacherPaymentInfoInput,
} from "@estudioya/shared";
import { api, apiDownload, isApiError } from "@/lib/api";

const PAYMENT_INFO_KEY = ["teachers", "me", "payment-info"] as const;
const teacherListKey = (status: BookingStatus) =>
  ["bookings", "list", "teacher", status] as const;

/** Lo máximo que da la API por página. Alcanza para lo pendiente de un profe; si hay más, se avisa. */
export const TEACHER_LIST_PAGE_SIZE = 50;
/** Las listas se vuelven a pedir cada minuto y al volver a la pestaña: los alumnos avisan pagos. */
const LIST_REFETCH_MS = 60_000;

/**
 * Alias y titular. También sirve para saber si el usuario es profesor aprobado: la API responde
 * `404` si no tiene perfil y `409` si la solicitud todavía no fue aprobada.
 */
export function usePaymentInfo() {
  return useQuery({
    queryKey: PAYMENT_INFO_KEY,
    queryFn: ({ signal }) => api.get<TeacherPaymentInfoDto>("/teachers/me/payment-info", { signal }),
    retry: false,
  });
}

export function useSavePaymentInfo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TeacherPaymentInfoInput) =>
      api.put<TeacherPaymentInfoDto>("/teachers/me/payment-info", input),
    onSuccess: (info) => {
      qc.setQueryData(PAYMENT_INFO_KEY, info);
      // El perfil propio (FE-21) muestra si le faltan los datos de cobro.
      void qc.invalidateQueries({ queryKey: ["teachers", "me"] });
    },
  });
}

/**
 * Reservas de mis clases en un estado. Las que esperan pago, solo las que todavía no terminaron;
 * las canceladas, todas (una devolución pendiente puede ser de una clase que ya pasó).
 */
export function useTeacherBookings(status: BookingStatus, enabled = true) {
  const onlyUpcoming = status === "PENDING_PAYMENT" || status === "PAYMENT_REPORTED";
  return useQuery({
    queryKey: teacherListKey(status),
    queryFn: ({ signal }) =>
      api.get<Paginated<BookingDto>>("/bookings", {
        query: {
          role: "teacher",
          status,
          when: onlyUpcoming ? "upcoming" : undefined,
          pageSize: TEACHER_LIST_PAGE_SIZE,
        },
        signal,
      }),
    enabled,
    refetchInterval: LIST_REFETCH_MS,
    refetchOnWindowFocus: true,
  });
}

/**
 * Después de confirmar, rechazar o devolver se actualizan todas las listas y detalles de reservas.
 * También ante un `409`: la reserva cambió mientras tanto (el alumno canceló, venció o ya estaba
 * resuelta), así que la lista que se ve quedó vieja.
 */
function useBookingAction<TVars>(request: (vars: TVars) => Promise<BookingDto>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (booking) => {
      void qc.invalidateQueries({ queryKey: ["bookings"] });
      void qc.invalidateQueries({ queryKey: ["teachers", "availability", booking.teacher.id] });
    },
    onError: (error) => {
      if (isApiError(error) && error.status === 409) {
        void qc.invalidateQueries({ queryKey: ["bookings"] });
      }
    },
  });
}

export const useConfirmPayment = () =>
  useBookingAction((id: string) => api.post<BookingDto>(`/bookings/${id}/confirm`));

export const useRejectBooking = () =>
  useBookingAction(({ id, input }: { id: string; input: RejectBookingInput }) =>
    api.post<BookingDto>(`/bookings/${id}/reject`, input),
  );

export const useMarkRefundDone = () =>
  useBookingAction((id: string) => api.post<BookingDto>(`/bookings/${id}/refund-done`));

const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

/** Baja el comprobante (solo el profe de la clase y los admins). Mismo mecanismo que los documentos de FE-08. */
export function useDownloadPaymentProof() {
  return useMutation({
    mutationFn: async (booking: BookingDto) => {
      const blob = await apiDownload(`/bookings/${booking.id}/payment-proof`);
      const ext = EXTENSIONS[blob.type] ?? EXTENSIONS[booking.paymentProof?.mimeType ?? ""] ?? "bin";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `comprobante-${booking.student.lastName}-${booking.startsAt.slice(0, 10)}.${ext}`
        .toLowerCase()
        .replace(/\s+/g, "-");
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    },
  });
}
