import { BOOKING_CONFIRM_WINDOW_HOURS, formatArs, isActiveBookingStatus, type BookingStatus } from "@estudioya/shared";
import { CalendarIcon, CircleAlertIcon, HourglassIcon, RotateCcwIcon, VideoIcon } from "lucide-react";
import Link from "next/link";
import { BOOKINGS } from "../_data";
import { Avatar, Badge, CLASS_TYPE_LABEL, Card, DesignNote, PageTitle, formatDateTime, formatTime } from "../_components/ui";

export const metadata = { title: "Mis reservas" };

const STATUS: Record<BookingStatus, { label: string; tone: "yellow" | "green" | "navy" | "red" | "neutral" }> = {
  PENDING_PAYMENT: { label: "Falta transferir", tone: "yellow" },
  PAYMENT_REPORTED: { label: "Pago informado", tone: "yellow" },
  CONFIRMED: { label: "Confirmada", tone: "green" },
  COMPLETED: { label: "Completada", tone: "navy" },
  REJECTED: { label: "Rechazada", tone: "red" },
  CANCELLED: { label: "Cancelada", tone: "red" },
  EXPIRED: { label: "Vencida", tone: "neutral" },
};

const CANCELLED_BY = { STUDENT: "Cancelaste vos", TEACHER: "Canceló el profesor", SYSTEM: "Cancelada por el sistema", ADMIN: "Cancelada por soporte" };

/** Línea de detalle según el estado: qué pasa ahora y quién tiene que hacer algo. */
function StatusDetail({ b }: { b: (typeof BOOKINGS)[number] }) {
  const firstName = b.teacherName.split(" ")[0];
  if (b.status === "PENDING_PAYMENT" && b.paymentDueAt)
    return (
      <p className="mt-2 text-sm text-yellow-900">
        Transferí {formatArs(b.amountCents)} y avisá antes de las <strong>{formatTime(b.paymentDueAt)}</strong> o se libera el lugar.
      </p>
    );
  if (b.status === "PAYMENT_REPORTED")
    return (
      <p className="mt-2 flex items-start gap-1 text-sm text-muted-foreground">
        <HourglassIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Esperando que {firstName} confirme tu pago (hasta {BOOKING_CONFIRM_WINDOW_HOURS} h desde tu aviso). Tu lugar sigue guardado.
      </p>
    );
  if (b.status === "REJECTED")
    return (
      <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
        <strong>Motivo:</strong> {b.rejectionReason}
      </p>
    );
  if (b.status === "CANCELLED")
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">{b.cancelledBy && CANCELLED_BY[b.cancelledBy]}.</span>
        {b.refundDue && !b.refundDoneAt && (
          <>
            <Badge tone="yellow">
              <RotateCcwIcon className="size-3" aria-hidden="true" /> Devolución pendiente
            </Badge>
            <span className="text-muted-foreground">
              {firstName} tiene que devolverte {formatArs(b.amountCents)} por transferencia.
            </span>
          </>
        )}
        {b.refundDue && b.refundDoneAt && (
          <Badge tone="green">
            <RotateCcwIcon className="size-3" aria-hidden="true" /> Devolución hecha
          </Badge>
        )}
      </div>
    );
  if (b.status === "EXPIRED") return <p className="mt-2 text-sm text-muted-foreground">No se avisó el pago a tiempo y se liberó el lugar.</p>;
  return null;
}

function ReviewForm() {
  return (
    <form className="mt-4 space-y-3 rounded-lg bg-muted p-4" aria-label="Dejar reseña">
      <fieldset>
        <legend className="mb-1 text-sm font-medium">¿Cómo fue la clase?</legend>
        <div className="flex flex-row-reverse justify-end gap-1 text-2xl">
          {/* Estrellas accesibles con radios; el orden invertido permite pintar "hasta la elegida" con CSS. */}
          {[5, 4, 3, 2, 1].map((n) => (
            <label
              key={n}
              className="cursor-pointer text-border has-checked:text-brand-orange [label:has(:checked)~&]:text-brand-orange"
            >
              <input type="radio" name="rating" value={n} className="sr-only" defaultChecked={n === 4} />
              <span aria-hidden="true">★</span>
              <span className="sr-only">{n} estrellas</span>
            </label>
          ))}
        </div>
      </fieldset>
      <textarea
        className="min-h-20 w-full rounded-lg border border-input bg-white p-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        placeholder="Contá qué te sirvió (opcional)"
        aria-label="Comentario"
      />
      <button type="button" className="rounded-lg bg-brand-orange-strong px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
        Publicar reseña
      </button>
    </form>
  );
}

function BookingItem({ b }: { b: (typeof BOOKINGS)[number] }) {
  const s = STATUS[b.status];
  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar name={b.teacherName} />
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-brand-navy">{b.subjectName}</h3>
            <Badge tone={s.tone}>{s.label}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            con {b.teacherName} · {CLASS_TYPE_LABEL[b.classType]} · {b.durationMinutes} min · {formatArs(b.amountCents)}
          </p>
          <p className="mt-1 flex items-center gap-1 text-sm">
            <CalendarIcon className="size-4 text-muted-foreground" aria-hidden="true" /> {formatDateTime(b.startsAt)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
          {b.status === "PENDING_PAYMENT" && (
            <>
              <Link href="/mockups/reservar" className="rounded-lg bg-brand-orange-strong px-4 py-2 text-sm font-semibold text-white">
                Ver datos para transferir
              </Link>
              <button type="button" className="text-sm text-destructive hover:underline">
                Cancelar reserva
              </button>
            </>
          )}
          {b.status === "PAYMENT_REPORTED" && (
            <button type="button" className="text-sm text-destructive hover:underline">
              Cancelar reserva
            </button>
          )}
          {b.status === "REJECTED" && (
            <button type="button" className="inline-flex items-center gap-1 text-sm font-medium text-brand-navy hover:underline">
              <CircleAlertIcon className="size-4" aria-hidden="true" /> Reclamar a soporte
            </button>
          )}
          {b.status === "CANCELLED" && b.refundDue && !b.refundDoneAt && (
            <button type="button" className="inline-flex items-center gap-1 text-sm font-medium text-brand-navy hover:underline">
              <CircleAlertIcon className="size-4" aria-hidden="true" /> No recibí la devolución
            </button>
          )}
          {b.status === "CONFIRMED" && (
            <>
              <button type="button" className="inline-flex items-center gap-1 rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white">
                <VideoIcon className="size-4" aria-hidden="true" /> Entrar a la clase
              </button>
              <button type="button" className="text-sm text-destructive hover:underline">
                Cancelar reserva
              </button>
            </>
          )}
          {b.status === "COMPLETED" && b.reviewed && <span className="text-sm text-muted-foreground">Ya dejaste tu reseña</span>}
        </div>
      </div>
      <StatusDetail b={b} />
      {b.status === "COMPLETED" && !b.reviewed && <ReviewForm />}
    </Card>
  );
}

export default function MisReservasMockupPage() {
  // Próximas = reservas activas (ocupan cupo): PENDING_PAYMENT, PAYMENT_REPORTED y CONFIRMED.
  const upcoming = BOOKINGS.filter((b) => isActiveBookingStatus(b.status)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  // Pasadas: las devoluciones pendientes primero; el resto de la más nueva a la más vieja.
  const refundPending = (b: (typeof BOOKINGS)[number]) => (b.refundDue && !b.refundDoneAt ? 1 : 0);
  const past = BOOKINGS.filter((b) => !upcoming.includes(b)).sort(
    (a, b) => refundPending(b) - refundPending(a) || b.startsAt.localeCompare(a.startsAt),
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Mis reservas" />

      <div role="tablist" aria-label="Filtrar reservas" className="mb-6 inline-flex rounded-lg bg-muted p-1 text-sm">
        <button role="tab" aria-selected="true" className="rounded-md bg-white px-4 py-1.5 font-semibold shadow-sm">
          Próximas ({upcoming.length})
        </button>
        <button role="tab" aria-selected="false" className="rounded-md px-4 py-1.5 text-muted-foreground">
          Pasadas ({past.length})
        </button>
      </div>

      <section className="space-y-3" aria-label="Próximas">
        {upcoming.map((b) => (
          <BookingItem key={b.id} b={b} />
        ))}
      </section>

      <h2 className="mt-10 mb-3 text-lg font-semibold text-brand-navy">Pasadas</h2>
      <p className="mb-3 text-xs text-muted-foreground">(En la pantalla real se ven al elegir la pestaña &quot;Pasadas&quot;.)</p>
      <section className="space-y-3" aria-label="Pasadas">
        {past.map((b) => (
          <BookingItem key={b.id} b={b} />
        ))}
      </section>

      <div className="mt-6 space-y-2">
        <DesignNote>
          &quot;Cancelar reserva&quot; abre una confirmación que dice si corresponde devolución según BR-13 (más o menos de 24 h antes) y
          aclara que la devolución la hace el profesor por transferencia, no EstudioYA.
        </DesignNote>
        <DesignNote>
          una reserva cancelada con devolución pendiente se muestra en &quot;Pasadas&quot; pero arriba de todo, hasta que el profesor marque
          &quot;Devolución hecha&quot;. Si no la hace, el alumno reclama por soporte (BR-13).
        </DesignNote>
        <DesignNote>
          rechazada: el profesor no recibió el pago o no puede dar la clase, siempre con motivo. Si el alumno sí transfirió, reclama por soporte
          con el comprobante.
        </DesignNote>
        <DesignNote>
          el formulario de reseña aparece solo en clases completadas sin reseña (BR-08) y no se puede editar después.
        </DesignNote>
        <DesignNote>el profesor ve esta misma pantalla con sus alumnos (<code>GET /bookings?role=teacher</code>).</DesignNote>
      </div>
    </div>
  );
}
