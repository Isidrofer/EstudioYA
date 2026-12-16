"use client";

/**
 * "Cancelar reserva" del alumno (FE-10). Antes de cancelar explica qué pasa con la plata según
 * BR-13: devolución total si ya pagó y faltan 24 h o más; si no, no hay devolución. La devolución
 * la hace el profesor por transferencia, no EstudioYA.
 */
import { formatArs, type BookingDto } from "@estudioya/shared";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCancelBooking } from "@/hooks/use-bookings";
import { isApiError } from "@/lib/api";
import { formatDay, formatTime } from "@/lib/dates";
import { studentCancellationOutcome } from "./booking-helpers";

const MIN_REASON = 10;

export function CancelBooking({ booking }: { booking: BookingDto }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const cancel = useCancelBooking(booking.id);
  const reasonId = useId();
  const titleId = useId();

  if (!booking.canCancel) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm font-medium text-destructive hover:underline"
      >
        Cancelar reserva
      </button>
    );
  }

  const outcome = studentCancellationOutcome(booking, new Date());
  const teacher = booking.teacher.firstName;
  const trimmed = reason.trim();
  const reasonTooShort = trimmed.length > 0 && trimmed.length < MIN_REASON;
  const apiError = isApiError(cancel.error) ? cancel.error : null;

  return (
    <section
      aria-labelledby={titleId}
      className="space-y-3 rounded-lg border border-destructive/30 bg-red-50/60 p-4 text-sm"
    >
      <h3 id={titleId} className="font-semibold text-red-900">
        ¿Cancelar la clase del {formatDay(booking.startsAt).toLowerCase()} a las{" "}
        {formatTime(booking.startsAt)}?
      </h3>
      {outcome === "nothing-paid" && (
        <p>
          Todavía no avisaste tu pago, así que no hay nada para devolver. Si ya transferiste, avisá
          primero con &quot;Ya transferí&quot; para que {teacher} te devuelva la plata.
        </p>
      )}
      {outcome === "refund" && (
        <p>
          Como faltan más de 24 h, te corresponde la <strong>devolución total</strong>: {teacher} te
          devuelve {formatArs(booking.amountCents)} por transferencia. EstudioYA no maneja la plata.
        </p>
      )}
      {outcome === "no-refund" && (
        <p>
          Faltan menos de 24 h para la clase: <strong>no hay devolución</strong> de los{" "}
          {formatArs(booking.amountCents)} que transferiste.
        </p>
      )}
      <p className="text-muted-foreground">El lugar se libera para otro alumno.</p>

      <div>
        <label htmlFor={reasonId} className="mb-1 block font-medium">
          Motivo (opcional)
        </label>
        <textarea
          id={reasonId}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          aria-invalid={reasonTooShort || undefined}
          aria-describedby={reasonTooShort ? `${reasonId}-error` : undefined}
          className="min-h-16 w-full rounded-lg border border-input bg-white p-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          placeholder={`Se lo mostramos a ${teacher}`}
        />
        {reasonTooShort && (
          <p id={`${reasonId}-error`} className="mt-1 text-xs text-destructive">
            Si escribís un motivo, que tenga al menos {MIN_REASON} caracteres.
          </p>
        )}
      </div>

      {apiError && (
        <p role="alert" className="text-destructive">
          {apiError.fieldError("reason") ?? apiError.detail ?? apiError.title}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="destructive"
          disabled={cancel.isPending || reasonTooShort}
          onClick={() => cancel.mutate(trimmed, { onSuccess: () => setOpen(false) })}
        >
          {cancel.isPending ? "Cancelando…" : "Sí, cancelar"}
        </Button>
        <Button
          variant="outline"
          disabled={cancel.isPending}
          onClick={() => {
            setOpen(false);
            cancel.reset();
          }}
        >
          No, volver
        </Button>
      </div>
    </section>
  );
}
