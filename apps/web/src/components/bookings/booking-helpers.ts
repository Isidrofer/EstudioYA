/**
 * Textos y cálculos de las reservas para la web (FE-10). Las reglas de verdad las aplica la API:
 * acá solo se explican antes de que el alumno toque un botón.
 */
import {
  MAX_PAYMENT_PROOF_BYTES,
  type BookingDto,
  type BookingStatus,
} from "@estudioya/shared";
import type { BadgeTone } from "@/components/ui/badge";

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: BadgeTone }> = {
  PENDING_PAYMENT: { label: "Falta transferir", tone: "yellow" },
  PAYMENT_REPORTED: { label: "Pago informado", tone: "yellow" },
  CONFIRMED: { label: "Confirmada", tone: "green" },
  COMPLETED: { label: "Completada", tone: "navy" },
  REJECTED: { label: "Rechazada", tone: "red" },
  CANCELLED: { label: "Cancelada", tone: "red" },
  EXPIRED: { label: "Vencida", tone: "neutral" },
};

export const CANCELLED_BY_LABEL: Record<NonNullable<BookingDto["cancelledBy"]>, string> = {
  STUDENT: "La cancelaste vos",
  TEACHER: "La canceló el profesor",
  SYSTEM: "La canceló EstudioYA",
  ADMIN: "La canceló soporte",
};

/** Monto en pesos sin separadores ni signo, como se escribe en la app del banco (ej. "15000"). */
export const plainPesos = (cents: number): string => String(Math.round(cents / 100));

/** Tiempo que falta en "m:ss" (o "h:mm:ss" si pasa de una hora). Nunca negativo. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** Tamaño legible: "180 KB", "1,2 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;
}

const PROOF_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const PROOF_ACCEPT = PROOF_TYPES.join(",");

/**
 * Revisión rápida del comprobante antes de subirlo. La API lo vuelve a validar por contenido;
 * esto solo evita esperar la subida para enterarse de que el archivo no sirve.
 */
export function proofFileError(file: File): string | null {
  if (!PROOF_TYPES.includes(file.type)) return "Formato no permitido. Subí un PDF, JPG o PNG.";
  if (file.size > MAX_PAYMENT_PROOF_BYTES) return "El archivo pesa más de 5 MB.";
  return null;
}

/** Si el alumno ya transfirió según lo que sabe la plataforma (avisó o el profe confirmó). */
const hasPaid = (b: BookingDto) => b.status === "PAYMENT_REPORTED" || b.status === "CONFIRMED";

/**
 * Qué pasa con la plata si el alumno cancela ahora (BR-13), para el texto de la confirmación.
 * Mismo criterio que la API: devolución total si ya pagó y faltan 24 h o más.
 */
export function studentCancellationOutcome(
  b: BookingDto,
  now: Date,
): "nothing-paid" | "refund" | "no-refund" {
  if (!hasPaid(b)) return "nothing-paid";
  return now < new Date(b.freeCancellationUntil) ? "refund" : "no-refund";
}
