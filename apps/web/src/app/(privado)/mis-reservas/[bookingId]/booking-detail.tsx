"use client";

/**
 * Detalle de una reserva para el alumno (FE-10, diseño de `/mockups/reservar`).
 * Muestra lo que hay que hacer según el estado:
 *  - `PENDING_PAYMENT`: monto, alias y titular con "Copiar", cuenta regresiva del plazo (BR-06) y
 *    "Ya transferí" con comprobante opcional.
 *  - `PAYMENT_REPORTED`: espera la confirmación del profe (BR-12); se puede cambiar el comprobante.
 *  - `CONFIRMED`: link de la videollamada.
 *  - Rechazada, cancelada (con devolución pendiente o hecha), vencida o completada.
 * El alias solo llega mientras la reserva espera el pago (BR-20). Nunca hay anuncios acá (BR-23).
 */
import {
  BOOKING_CONFIRM_WINDOW_HOURS,
  formatArs,
  isActiveBookingStatus,
  type BookingDto,
} from "@estudioya/shared";
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  HourglassIcon,
  InfoIcon,
  PaperclipIcon,
  RotateCcwIcon,
  SendIcon,
  ShieldCheckIcon,
  TimerIcon,
  VideoIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  BOOKING_STATUS,
  CANCELLED_BY_LABEL,
  PROOF_ACCEPT,
  formatCountdown,
  plainPesos,
  proofFileError,
} from "@/components/bookings/booking-helpers";
import { CancelBooking } from "@/components/bookings/cancel-booking";
import { CLASS_TYPE_LABEL } from "@/components/teachers/labels";
import { TeacherAvatar } from "@/components/teachers/teacher-avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { useBooking, useReportPayment } from "@/hooks/use-bookings";
import { useNow } from "@/hooks/use-now";
import { isApiError } from "@/lib/api";
import { formatDay, formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-border bg-white p-6 shadow-sm", className)}>
      {children}
    </div>
  );
}

function Notice({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
      <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon}</span>
      <span>{children}</span>
    </p>
  );
}

/** Plazo para transferir y avisar (BR-06). Cuando llega a cero vuelve a pedir la reserva (queda vencida). */
function PaymentDeadline({ dueAt, onExpired }: { dueAt: string; onExpired: () => void }) {
  const now = useNow();
  const left = new Date(dueAt).getTime() - now.getTime();
  const expired = left <= 0;
  const notified = useRef(false);

  useEffect(() => {
    if (expired && !notified.current) {
      notified.current = true;
      onExpired();
    }
  }, [expired, onExpired]);

  if (expired) {
    return (
      <div role="status" className="mb-5 rounded-lg bg-muted px-4 py-3 text-sm">
        Se terminó el plazo para avisar el pago. Actualizando…
      </div>
    );
  }
  return (
    <div
      className={cn(
        "mb-5 flex items-center gap-2 rounded-lg px-4 py-3 text-sm",
        left < 2 * 60_000 ? "bg-red-100 text-red-900" : "bg-yellow-100 text-yellow-900",
      )}
    >
      <TimerIcon className="size-5 shrink-0" aria-hidden="true" />
      <span>
        Tenés hasta las <strong>{formatTime(dueAt)}</strong> para transferir y avisar. Quedan{" "}
        {/* El número cambia cada segundo: no se anuncia para no saturar al lector de pantalla. */}
        <strong aria-hidden="true" className="tabular-nums">
          {formatCountdown(left)}
        </strong>
        <span className="sr-only">menos de {Math.ceil(left / 60_000)} minutos</span>.
      </span>
    </div>
  );
}

function TransferData({ booking }: { booking: BookingDto }) {
  const info = booking.paymentInfo;
  if (!info) return null;
  return (
    <section
      aria-labelledby="datos-transferencia"
      className="space-y-3 rounded-lg border-2 border-brand-navy/15 bg-muted/50 p-4"
    >
      <h2 id="datos-transferencia" className="text-sm font-semibold text-brand-navy">
        Datos para transferir
      </h2>
      <dl className="space-y-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <dt className="text-xs text-muted-foreground">Monto exacto</dt>
            <dd className="text-xl font-bold text-brand-navy">{formatArs(booking.amountCents)}</dd>
          </div>
          <CopyButton value={plainPesos(booking.amountCents)} label="monto" />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Alias</dt>
            <dd className="truncate font-mono text-base font-semibold">{info.paymentAlias}</dd>
          </div>
          <CopyButton value={info.paymentAlias} label="alias" />
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Titular de la cuenta</dt>
          <dd className="font-medium">{info.paymentHolderName}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        Revisá que el titular coincida antes de confirmar en tu banco. EstudioYA no cobra comisión:
        el 100 % es para {booking.teacher.firstName}.
      </p>
    </section>
  );
}

/** "Ya transferí" (primera vez) o "Cambiar comprobante" (si ya avisó y la clase no empezó). */
function ReportPaymentForm({ booking }: { booking: BookingDto }) {
  const report = useReportPayment(booking.id);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const replacing = booking.status === "PAYMENT_REPORTED";
  const apiError = isApiError(report.error) ? report.error : null;
  const shownError =
    fileError ?? apiError?.fieldError("file") ?? apiError?.detail ?? apiError?.title;

  function choose(f: File | null) {
    report.reset();
    setFile(f);
    setFileError(f ? proofFileError(f) : null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (fileError || (replacing && !file)) return;
    report.mutate(file, {
      onSuccess: () => {
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
      },
    });
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-3 border-t border-border pt-4"
      aria-label={replacing ? "Cambiar comprobante" : "Avisar que transferí"}
    >
      <div>
        <label htmlFor={inputId} className="mb-1 flex items-center gap-1 text-sm font-medium">
          <PaperclipIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          {replacing
            ? booking.hasPaymentProof
              ? "Cambiar el comprobante"
              : "Adjuntar el comprobante"
            : "Comprobante (opcional)"}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={PROOF_ACCEPT}
          onChange={(e) => choose(e.target.files?.[0] ?? null)}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={`${inputId}-help${shownError ? ` ${inputId}-error` : ""}`}
          className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium"
        />
        <p id={`${inputId}-help`} className="mt-1 text-xs text-muted-foreground">
          PDF, JPG o PNG, hasta 5 MB. Solo lo ven {booking.teacher.firstName} y el equipo de soporte.
        </p>
        {shownError && (
          <p id={`${inputId}-error`} role="alert" className="mt-1 text-sm text-destructive">
            {shownError}
          </p>
        )}
      </div>
      {replacing ? (
        <Button type="submit" variant="outline" disabled={!file || !!fileError || report.isPending}>
          {report.isPending ? "Subiendo…" : "Subir comprobante"}
        </Button>
      ) : (
        <button
          type="submit"
          disabled={!!fileError || report.isPending}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange-strong py-3 font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          <SendIcon className="size-4" aria-hidden="true" />
          {report.isPending ? "Avisando…" : "Ya transferí"}
        </button>
      )}
      {report.isSuccess && replacing && (
        <p role="status" className="text-sm text-green-800">
          Listo, actualizamos el comprobante.
        </p>
      )}
    </form>
  );
}

function Steps({ teacher }: { teacher: string }) {
  const steps = [
    "Transferí desde tu banco o billetera virtual.",
    'Tocá "Ya transferí". Si querés, adjuntá el comprobante.',
    `${teacher} confirma que le llegó el pago y tu clase queda confirmada.`,
  ];
  return (
    <ol className="space-y-2 text-sm">
      {steps.map((text, i) => (
        <li key={i} className="flex gap-2">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-white">
            {i + 1}
          </span>
          {text}
        </li>
      ))}
    </ol>
  );
}

/** Bloque principal según el estado de la reserva. */
function StatusSection({ booking }: { booking: BookingDto }) {
  const teacher = booking.teacher.firstName;

  switch (booking.status) {
    case "PENDING_PAYMENT":
      return (
        <>
          <TransferData booking={booking} />
          <Steps teacher={teacher} />
          {booking.canReportPayment && <ReportPaymentForm key={booking.status} booking={booking} />}
          <Notice icon={<ShieldCheckIcon />}>
            Si no avisás antes del plazo, la reserva vence y se libera el lugar.
          </Notice>
        </>
      );
    case "PAYMENT_REPORTED":
      return (
        <>
          <div className="space-y-2 rounded-lg bg-yellow-50 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-brand-navy">
              <HourglassIcon className="size-5 text-yellow-700" aria-hidden="true" /> Avisaste tu
              pago
            </p>
            <p className="text-muted-foreground">
              {teacher} tiene hasta {BOOKING_CONFIRM_WINDOW_HOURS} h para confirmarlo (y nunca
              después del inicio de la clase). Mientras tanto tu lugar sigue guardado. Si no lo
              confirma antes de que empiece, la reserva se cancela y te devuelve la plata.
            </p>
            <p className="text-muted-foreground">
              {booking.hasPaymentProof ? "Adjuntaste el comprobante." : "No adjuntaste comprobante."}
            </p>
          </div>
          <TransferData booking={booking} />
          {booking.canReportPayment && <ReportPaymentForm key={booking.status} booking={booking} />}
        </>
      );
    case "CONFIRMED":
      return (
        <div className="space-y-3 rounded-lg bg-green-50 p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold text-green-900">
            <CheckCircle2Icon className="size-5" aria-hidden="true" /> {teacher} confirmó tu pago.
            ¡Tu clase está confirmada!
          </p>
          {booking.meetingUrl ? (
            <a
              href={booking.meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                buttonVariants({ size: "lg" }),
                "bg-brand-navy px-4 font-semibold text-white hover:bg-brand-navy/90",
              )}
            >
              <VideoIcon aria-hidden="true" /> Entrar a la clase
              <span className="sr-only">(se abre en otra pestaña)</span>
            </a>
          ) : (
            <p className="text-muted-foreground">El link de la videollamada aparece acá.</p>
          )}
        </div>
      );
    case "REJECTED":
      return (
        <div className="space-y-2 rounded-lg bg-red-50 p-4 text-sm text-red-900">
          <p className="font-semibold">{teacher} rechazó la reserva.</p>
          {booking.rejectionReason && (
            <p>
              <strong>Motivo:</strong> {booking.rejectionReason}
            </p>
          )}
          <p>Si transferiste, escribile a soporte con el comprobante y lo revisamos.</p>
        </div>
      );
    case "CANCELLED":
      return (
        <div className="space-y-2 rounded-lg bg-muted p-4 text-sm">
          <p className="font-semibold">
            {booking.cancelledBy ? CANCELLED_BY_LABEL[booking.cancelledBy] : "Reserva cancelada"}.
          </p>
          {booking.cancelReason && (
            <p className="text-muted-foreground">
              <strong>Motivo:</strong> {booking.cancelReason}
            </p>
          )}
          {booking.refundDue && !booking.refundDoneAt && (
            <p className="flex flex-wrap items-center gap-2">
              <Badge tone="yellow">
                <RotateCcwIcon className="size-3" aria-hidden="true" /> Devolución pendiente
              </Badge>
              {teacher} tiene que devolverte {formatArs(booking.amountCents)} por transferencia. Si
              no te llega, escribile a soporte.
            </p>
          )}
          {booking.refundDue && booking.refundDoneAt && (
            <p className="flex flex-wrap items-center gap-2">
              <Badge tone="green">
                <RotateCcwIcon className="size-3" aria-hidden="true" /> Devolución hecha
              </Badge>
              {teacher} marcó la devolución el {formatDay(booking.refundDoneAt).toLowerCase()}.
            </p>
          )}
        </div>
      );
    case "EXPIRED":
      return (
        <div className="space-y-3 rounded-lg bg-muted p-4 text-sm">
          <p className="font-semibold">Se liberó el lugar</p>
          <p className="text-muted-foreground">
            No se avisó el pago a tiempo. Si todavía querés la clase, fijate si el horario sigue
            libre.
          </p>
          <Link
            href={`/profesores/${booking.teacher.id}`}
            className={buttonVariants({ variant: "outline" })}
          >
            Ver horarios de {teacher}
          </Link>
        </div>
      );
    case "COMPLETED":
      return (
        <p className="rounded-lg bg-muted p-4 text-sm">
          Clase completada. Muy pronto vas a poder dejarle una reseña a {teacher}.
        </p>
      );
  }
}

export default function BookingDetail({ bookingId }: { bookingId: string }) {
  const query = useBooking(bookingId);

  if (query.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label="Cargando la reserva…"
        className="mx-auto max-w-xl space-y-3 px-4 py-10"
      >
        <div className="h-10 animate-pulse rounded-lg bg-muted" />
        <div className="h-96 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (query.isError) {
    const notFound = isApiError(query.error) && query.error.status === 404;
    return (
      <div role="alert" className="mx-auto max-w-xl space-y-3 px-4 py-10 text-center">
        <p className="text-muted-foreground">
          {notFound ? "No encontramos esta reserva." : "No pudimos cargar la reserva."}
        </p>
        {notFound ? (
          <Link href="/mis-reservas" className={buttonVariants({ variant: "outline" })}>
            Ir a mis reservas
          </Link>
        ) : (
          <Button variant="outline" onClick={() => query.refetch()}>
            Reintentar
          </Button>
        )}
      </div>
    );
  }

  const b = query.data;
  const teacherName = `${b.teacher.firstName} ${b.teacher.lastName}`;
  const status = BOOKING_STATUS[b.status];
  const isStudent = b.viewerRole === "STUDENT";

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <Link
        href="/mis-reservas"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" /> Mis reservas
      </Link>
      <h1 className="mb-1 text-2xl font-bold text-brand-navy">
        {b.status === "PENDING_PAYMENT" ? "Reservaste tu clase" : "Tu reserva"}
      </h1>
      {b.status === "PENDING_PAYMENT" && (
        <p className="mb-5 text-sm text-muted-foreground">
          Ahora transferile al profe y avisanos. El lugar ya está guardado para vos.
        </p>
      )}

      {isStudent && b.status === "PENDING_PAYMENT" && b.paymentDueAt && (
        <PaymentDeadline dueAt={b.paymentDueAt} onExpired={() => void query.refetch()} />
      )}

      <Card className="mt-4 space-y-4">
        <div className="flex items-center gap-3">
          <TeacherAvatar name={teacherName} url={b.teacher.avatarUrl} size="md" />
          <div className="min-w-0 flex-1">
            <Link
              href={`/profesores/${b.teacher.id}`}
              className="font-semibold text-brand-navy hover:underline"
            >
              {teacherName}
            </Link>
            <p className="text-sm text-muted-foreground">{b.subject.name}</p>
          </div>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>

        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>
              {formatDay(b.startsAt)}, {formatTime(b.startsAt)} a {formatTime(b.endsAt)} (hora de
              Argentina)
            </span>
          </li>
          <li className="flex items-center gap-2">
            <ClockIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>
              {b.durationMinutes} minutos · Clase {CLASS_TYPE_LABEL[b.classType].toLowerCase()} ·
              Videollamada · {formatArs(b.amountCents)}
            </span>
          </li>
        </ul>

        {isStudent ? (
          <StatusSection booking={b} />
        ) : (
          <div className="space-y-2 rounded-lg bg-muted p-4 text-sm">
            <p>
              Sos el profe de esta clase. Alumno: {b.student.firstName} {b.student.lastName}.
            </p>
            {(b.canConfirm || b.canReject || b.canMarkRefundDone) && (
              <Link href="/cobros" className={buttonVariants({ variant: "outline" })}>
                {b.canMarkRefundDone ? "Ir a devoluciones pendientes" : "Confirmar el pago en Cobros"}
              </Link>
            )}
          </div>
        )}

        {isStudent && isActiveBookingStatus(b.status) && (
          <Notice icon={<InfoIcon />}>
            Podés cancelar con devolución total hasta el{" "}
            {formatDay(b.freeCancellationUntil).toLowerCase()} a las{" "}
            {formatTime(b.freeCancellationUntil)} (24 h antes): {b.teacher.firstName} te devuelve la
            plata por transferencia. Después no hay devolución.
          </Notice>
        )}

        {isStudent && (
          <div className="border-t border-border pt-4 empty:hidden">
            <CancelBooking booking={b} />
          </div>
        )}
      </Card>
    </div>
  );
}
