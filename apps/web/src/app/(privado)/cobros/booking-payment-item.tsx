"use client";

/**
 * Tarjetas del panel de cobros (FE-19): una reserva que espera que el profe confirme el pago, y
 * una cancelada con devolución pendiente. Los botones aparecen según los permisos que manda la API
 * (`canConfirm`, `canReject`, `canMarkRefundDone`), no según reglas repetidas acá.
 */
import { formatArs, rejectBookingSchema, type BookingDto } from "@estudioya/shared";
import {
  CalendarIcon,
  CheckIcon,
  FileTextIcon,
  HourglassIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { formatBytes } from "@/components/bookings/booking-helpers";
import { CLASS_TYPE_LABEL } from "@/components/teachers/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useConfirmPayment,
  useDownloadPaymentProof,
  useMarkRefundDone,
  useRejectBooking,
} from "@/hooks/use-teacher-payments";
import { isApiError } from "@/lib/api";
import { formatDay, formatTime } from "@/lib/dates";

/** Quién canceló, visto desde el profe (los textos de `booking-helpers` están escritos para el alumno). */
function cancelledByText(b: BookingDto): string {
  switch (b.cancelledBy) {
    case "STUDENT":
      return `La canceló ${b.student.firstName}`;
    case "TEACHER":
      return "La cancelaste vos";
    case "SYSTEM":
      return "La canceló EstudioYA";
    case "ADMIN":
      return "La canceló soporte";
    default:
      return "Cancelada";
  }
}

const studentName = (b: BookingDto) => `${b.student.firstName} ${b.student.lastName}`;
const when = (iso: string) => `${formatDay(iso).toLowerCase()} a las ${formatTime(iso)}`;

/** Avisa al panel que la reserva cambió mientras tanto (`409`): la tarjeta desaparece al actualizar. */
export type ConflictHandler = (message: string) => void;

const isConflict = (error: unknown) => isApiError(error) && error.status === 409;

/** Mensaje de un error de la API para mostrar en la tarjeta. Los `409` se avisan arriba de la lista. */
function errorText(error: unknown): string | null {
  if (!error || isConflict(error)) return null;
  if (!isApiError(error)) return "Ocurrió un error inesperado. Probá de nuevo.";
  return error.detail ?? error.title;
}

function conflictMessage(b: BookingDto, error: unknown): string {
  const detail = isApiError(error) ? (error.detail ?? error.title) : "";
  return `La reserva de ${studentName(b)} cambió mientras tanto. ${detail}`.trim();
}

function Initials({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-navy/10 text-sm font-semibold text-brand-navy"
    >
      {initials}
    </span>
  );
}

function ItemShell({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <li className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">{children}</div>
      {footer}
    </li>
  );
}

function ClassSummary({ b, badge }: { b: BookingDto; badge: ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-brand-navy">{studentName(b)}</h3>
        {badge}
      </div>
      <p className="text-sm text-muted-foreground">
        {b.subject.name} · {CLASS_TYPE_LABEL[b.classType]} · {b.durationMinutes} min
      </p>
      <p className="mt-1 flex items-center gap-1 text-sm">
        <CalendarIcon className="size-4 text-muted-foreground" aria-hidden="true" />
        {formatDay(b.startsAt)}, {formatTime(b.startsAt)}
      </p>
    </>
  );
}

const REJECT_REASONS = [
  {
    id: "no-llego",
    label: "No me llegó la transferencia",
    message: "No me llegó la transferencia. Si la hiciste, escribile a soporte con el comprobante.",
  },
  {
    id: "monto",
    label: "El monto no coincide",
    message:
      "El monto que me llegó no coincide con el de la clase. Escribile a soporte para resolverlo.",
  },
  { id: "otro", label: "Otro motivo", message: "" },
] as const;

function RejectForm({
  b,
  onClose,
  onConflict,
}: {
  b: BookingDto;
  onClose: () => void;
  onConflict: ConflictHandler;
}) {
  const reject = useRejectBooking();
  const [reasonId, setReasonId] = useState<string>(REJECT_REASONS[0].id);
  const [message, setMessage] = useState<string>(REJECT_REASONS[0].message);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const baseId = useId();

  function choose(id: string) {
    setReasonId(id);
    setMessage(REJECT_REASONS.find((r) => r.id === id)?.message ?? "");
    setFieldError(null);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = rejectBookingSchema.safeParse({ reason: message });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Revisá el motivo.");
      document.getElementById(`${baseId}-msg`)?.focus();
      return;
    }
    setFieldError(null);
    reject.mutate(
      { id: b.id, input: parsed.data },
      {
        onError: (error) => {
          if (isConflict(error)) onConflict(conflictMessage(b, error));
          else if (isApiError(error)) setFieldError(error.fieldError("reason") ?? null);
        },
      },
    );
  }

  const apiError = fieldError ? null : errorText(reject.error);

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-3 rounded-lg bg-muted p-4"
      aria-label={`Rechazar la reserva de ${studentName(b)}`}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">¿Por qué rechazás la reserva?</legend>
        <div className="space-y-1.5 text-sm">
          {REJECT_REASONS.map((r) => (
            <label key={r.id} className="flex items-center gap-2">
              <input
                type="radio"
                name={`${baseId}-reason`}
                value={r.id}
                checked={reasonId === r.id}
                onChange={() => choose(r.id)}
              />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${baseId}-msg`} className="mb-1 block text-sm font-medium">
          Mensaje para {b.student.firstName}
        </label>
        <textarea
          id={`${baseId}-msg`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={500}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={`${baseId}-help${fieldError ? ` ${baseId}-error` : ""}`}
          className="min-h-20 w-full rounded-lg border border-input bg-white p-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <p id={`${baseId}-help`} className="mt-1 text-xs text-muted-foreground">
          {b.student.firstName} ve este mensaje y el lugar queda libre. Rechazá solo por problemas
          con el pago: el rechazo no genera devolución.
        </p>
        {fieldError && (
          <p id={`${baseId}-error`} className="mt-1 text-sm text-destructive">
            {fieldError}
          </p>
        )}
      </div>
      {apiError && (
        <p role="alert" className="text-sm text-destructive">
          {apiError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="destructive" size="lg" disabled={reject.isPending}>
          {reject.isPending ? "Rechazando…" : "Rechazar reserva"}
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={reject.isPending}>
          Volver
        </Button>
      </div>
    </form>
  );
}

/** Segunda confirmación: el profe tiene que ver la plata en su cuenta antes de confirmar. */
function ConfirmBox({
  b,
  onClose,
  onConflict,
}: {
  b: BookingDto;
  onClose: () => void;
  onConflict: ConflictHandler;
}) {
  const confirm = useConfirmPayment();
  const titleId = useId();
  const error = errorText(confirm.error);
  return (
    <section aria-labelledby={titleId} className="mt-4 space-y-3 rounded-lg bg-green-50 p-4 text-sm">
      <h4 id={titleId} className="font-semibold text-green-900">
        ¿Ves {formatArs(b.amountCents)} de {studentName(b)} en tu cuenta?
      </h4>
      <p className="text-muted-foreground">
        Al confirmar, la clase queda confirmada y {b.student.firstName} recibe el link de la
        videollamada.
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="lg"
          onClick={() =>
            confirm.mutate(b.id, {
              onError: (error) => {
                if (isConflict(error)) onConflict(conflictMessage(b, error));
              },
            })
          }
          disabled={confirm.isPending}
          className="bg-brand-orange-strong font-semibold text-white hover:bg-brand-orange-strong/90"
        >
          {confirm.isPending ? "Confirmando…" : "Sí, me llegó"}
        </Button>
        <Button variant="outline" size="lg" onClick={onClose} disabled={confirm.isPending}>
          Volver
        </Button>
      </div>
    </section>
  );
}

function ProofButton({ b }: { b: BookingDto }) {
  const download = useDownloadPaymentProof();
  if (!b.paymentProof) {
    return b.status === "PAYMENT_REPORTED" ? (
      <p className="mt-2 text-xs text-muted-foreground">Sin comprobante adjunto.</p>
    ) : null;
  }
  const kind = b.paymentProof.mimeType === "application/pdf" ? "PDF" : "imagen";
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => download.mutate(b)}
        disabled={download.isPending}
        className="inline-flex items-center gap-1 text-sm font-medium text-brand-navy hover:underline disabled:opacity-60"
      >
        <FileTextIcon className="size-4" aria-hidden="true" />
        {download.isPending
          ? "Bajando comprobante…"
          : `Bajar comprobante (${kind}, ${formatBytes(b.paymentProof.sizeBytes)})`}
      </button>
      {download.isError && (
        <p role="alert" className="text-xs text-destructive">
          No pudimos bajar el comprobante. Probá de nuevo.
        </p>
      )}
    </div>
  );
}

export function PendingPaymentItem({ b, onConflict }: { b: BookingDto; onConflict: ConflictHandler }) {
  const [open, setOpen] = useState<"confirm" | "reject" | null>(null);
  const reported = b.status === "PAYMENT_REPORTED";

  return (
    <ItemShell
      footer={
        open === "confirm" ? (
          <ConfirmBox b={b} onClose={() => setOpen(null)} onConflict={onConflict} />
        ) : open === "reject" ? (
          <RejectForm b={b} onClose={() => setOpen(null)} onConflict={onConflict} />
        ) : null
      }
    >
      <Initials name={studentName(b)} />
      <div className="min-w-0 flex-1">
        <ClassSummary
          b={b}
          badge={
            <Badge tone="yellow">{reported ? "Pago informado" : "Sin aviso todavía"}</Badge>
          }
        />
        <p className="mt-2 text-lg font-bold text-brand-navy">{formatArs(b.amountCents)}</p>
        {reported && b.paymentReportedAt && (
          <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
            <HourglassIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              Avisó el {when(b.paymentReportedAt)}. Confirmá antes de que empiece la clase: si no, la
              reserva se cancela con devolución y cuenta como cancelación tuya.
            </span>
          </p>
        )}
        {!reported && b.paymentDueAt && (
          <p className="mt-1 text-xs text-muted-foreground">
            Tiene hasta las {formatTime(b.paymentDueAt)} para transferir y avisar. Si ya ves la plata
            en tu cuenta, podés confirmar sin esperar el aviso.
          </p>
        )}
        <ProofButton b={b} />
      </div>
      {open === null && (b.canConfirm || b.canReject) && (
        <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
          {b.canConfirm && (
            <Button
              size="lg"
              onClick={() => setOpen("confirm")}
              className="bg-brand-orange-strong px-4 font-semibold text-white hover:bg-brand-orange-strong/90"
            >
              <CheckIcon aria-hidden="true" /> Me llegó, confirmar
              <span className="sr-only"> el pago de {studentName(b)}</span>
            </Button>
          )}
          {b.canReject && (
            <Button
              size="lg"
              variant="outline"
              onClick={() => setOpen("reject")}
              className="px-4 text-destructive hover:bg-red-50 hover:text-destructive"
            >
              <XIcon aria-hidden="true" /> No me llegó
              <span className="sr-only">, rechazar la reserva de {studentName(b)}</span>
            </Button>
          )}
        </div>
      )}
    </ItemShell>
  );
}

export function PendingRefundItem({ b, onConflict }: { b: BookingDto; onConflict: ConflictHandler }) {
  const [confirming, setConfirming] = useState(false);
  const mark = useMarkRefundDone();
  const error = errorText(mark.error);
  const titleId = useId();

  return (
    <ItemShell
      footer={
        confirming ? (
          <section
            aria-labelledby={titleId}
            className="mt-4 space-y-3 rounded-lg bg-muted p-4 text-sm"
          >
            <h4 id={titleId} className="font-semibold text-brand-navy">
              ¿Ya le devolviste {formatArs(b.amountCents)} a {studentName(b)}?
            </h4>
            <p className="text-muted-foreground">
              {b.student.firstName} va a ver la devolución como hecha. Si después dice que no le
              llegó, lo resuelve soporte con el comprobante de tu transferencia.
            </p>
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="lg"
                onClick={() =>
                  mark.mutate(b.id, {
                    onError: (error) => {
                      if (isConflict(error)) onConflict(conflictMessage(b, error));
                    },
                  })
                }
                disabled={mark.isPending}
                className="bg-brand-navy px-4 font-semibold text-white hover:bg-brand-navy/90"
              >
                {mark.isPending ? "Guardando…" : "Sí, ya la devolví"}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => setConfirming(false)}
                disabled={mark.isPending}
              >
                Volver
              </Button>
            </div>
          </section>
        ) : null
      }
    >
      <Initials name={studentName(b)} />
      <div className="min-w-0 flex-1">
        <ClassSummary
          b={b}
          badge={
            <Badge tone="yellow">
              <RotateCcwIcon className="size-3" aria-hidden="true" /> Devolución pendiente
            </Badge>
          }
        />
        <p className="mt-1 text-sm">
          {cancelledByText(b)}
          {b.cancelReason ? `: ${b.cancelReason}` : "."}
        </p>
        <p className="mt-2 text-lg font-bold text-brand-navy">Devolver {formatArs(b.amountCents)}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Transferíselo a la cuenta desde la que te pagó (la ves en el movimiento de tu banco).
        </p>
      </div>
      {!confirming && b.canMarkRefundDone && (
        <Button
          size="lg"
          onClick={() => setConfirming(true)}
          className="bg-brand-navy px-4 font-semibold text-white hover:bg-brand-navy/90"
        >
          Marcar devolución hecha
          <span className="sr-only"> a {studentName(b)}</span>
        </Button>
      )}
    </ItemShell>
  );
}
