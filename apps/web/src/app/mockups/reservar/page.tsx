import { BOOKING_CONFIRM_WINDOW_HOURS, BOOKING_PAYMENT_WINDOW_MINUTES, formatArs } from "@estudioya/shared";
import { CalendarIcon, ClockIcon, HourglassIcon, InfoIcon, PaperclipIcon, SendIcon, ShieldCheckIcon, TimerIcon } from "lucide-react";
import { SLOTS, TEACHER_PAYMENT_INFO, TEACHER_PROFILE, subjectName } from "../_data";
import { CopyButton } from "../_components/copy-button";
import { Avatar, Badge, CLASS_TYPE_LABEL, Card, DesignNote, PageTitle, formatDateTime, formatTime } from "../_components/ui";

export const metadata = { title: "Reservar y transferir" };

/** Monto en pesos sin separadores, como se escribe en la app del banco (ej: "15000"). */
const plainPesos = (cents: number) => String(Math.round(cents / 100));

export default function ReservarMockupPage() {
  const slot = SLOTS[0]!;
  const offer = TEACHER_PROFILE.subjects.find((s) => s.subjectId === slot.subjectId)!;
  const pricePerHour = offer.individualPriceCents!;
  // BR-02: importe = precio por hora × duración / 60. Se congela al reservar (amountCents).
  const amount = Math.round((pricePerHour * slot.durationMinutes) / 60);
  const teacherName = `${TEACHER_PROFILE.firstName} ${TEACHER_PROFILE.lastName}`;
  const paymentDueAt = "2026-11-25T22:42:00.000Z"; // la API lo devuelve al crear la reserva (POST /bookings)

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Reservaste tu clase" description="Ahora transferile al profesor y avisanos. El lugar ya está guardado para vos." />

      <div role="status" className="mb-5 flex items-center gap-2 rounded-lg bg-yellow-100 px-4 py-3 text-sm text-yellow-900">
        <TimerIcon className="size-5 shrink-0" aria-hidden="true" />
        <span>
          Tenés hasta las <strong>{formatTime(paymentDueAt)}</strong> para transferir y avisar ({BOOKING_PAYMENT_WINDOW_MINUTES} minutos). Quedan{" "}
          <strong>59:42</strong>.
        </span>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <Avatar name={teacherName} />
          <div className="flex-1">
            <p className="font-semibold text-brand-navy">{teacherName}</p>
            <p className="text-sm text-muted-foreground">{subjectName(slot.subjectId)}</p>
          </div>
          <Badge tone="yellow">Falta transferir</Badge>
        </div>

        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <CalendarIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>{formatDateTime(slot.startsAt)}</span> (hora de Argentina)
          </li>
          <li className="flex items-center gap-2">
            <ClockIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            {slot.durationMinutes} minutos · Clase {CLASS_TYPE_LABEL[slot.classType].toLowerCase()} · Videollamada · {formatArs(pricePerHour)} por hora
          </li>
        </ul>

        <section aria-labelledby="datos-transferencia" className="space-y-3 rounded-lg border-2 border-brand-navy/15 bg-muted/50 p-4">
          <h2 id="datos-transferencia" className="text-sm font-semibold text-brand-navy">
            Datos para transferir
          </h2>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <dt className="text-xs text-muted-foreground">Monto exacto</dt>
                <dd className="text-xl font-bold text-brand-navy">{formatArs(amount)}</dd>
              </div>
              <CopyButton value={plainPesos(amount)} label="monto" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">Alias</dt>
                <dd className="truncate font-mono text-base font-semibold">{TEACHER_PAYMENT_INFO.paymentAlias}</dd>
              </div>
              <CopyButton value={TEACHER_PAYMENT_INFO.paymentAlias} label="alias" />
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Titular de la cuenta</dt>
              <dd className="font-medium">{TEACHER_PAYMENT_INFO.paymentHolderName}</dd>
            </div>
          </dl>
          <p className="text-xs text-muted-foreground">
            Revisá que el titular coincida antes de confirmar en tu banco. EstudioYA no cobra comisión: el 100 % es para {TEACHER_PROFILE.firstName}.
          </p>
        </section>

        <ol className="space-y-2 text-sm">
          <li className="flex gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-white">1</span>
            Transferí desde tu banco o billetera virtual.
          </li>
          <li className="flex gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-white">2</span>
            Tocá &quot;Ya transferí&quot;. Si querés, adjuntá el comprobante.
          </li>
          <li className="flex gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-white">3</span>
            {TEACHER_PROFILE.firstName} confirma que le llegó el pago y tu clase queda confirmada. Te avisamos por email.
          </li>
        </ol>

        <form className="space-y-3 border-t border-border pt-4" aria-label="Avisar que transferí">
          <div>
            <label htmlFor="comprobante" className="mb-1 flex items-center gap-1 text-sm font-medium">
              <PaperclipIcon className="size-4 text-muted-foreground" aria-hidden="true" /> Comprobante (opcional)
            </label>
            <input
              id="comprobante"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              aria-describedby="comprobante-ayuda"
              className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium"
            />
            <p id="comprobante-ayuda" className="mt-1 text-xs text-muted-foreground">
              PDF, JPG o PNG, hasta 5 MB. Solo lo ven {TEACHER_PROFILE.firstName} y el equipo de soporte.
            </p>
          </div>
          <button
            type="button"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange-strong py-3 font-semibold text-white hover:opacity-90"
          >
            <SendIcon className="size-4" aria-hidden="true" /> Ya transferí
          </button>
        </form>

        <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          <ShieldCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          El profesor confirma tu pago. Si no avisás ni confirma antes de las {formatTime(paymentDueAt)}, la reserva vence y se libera el lugar.
        </p>
        <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Podés cancelar sin costo hasta 24 h antes de la clase: {TEACHER_PROFILE.firstName} te devuelve el total por transferencia. Después de eso no hay
          devolución.
        </p>

        <button type="button" className="block w-full text-center text-sm text-destructive hover:underline">
          Cancelar reserva
        </button>
      </Card>

      <h2 className="mt-8 mb-3 text-sm font-semibold text-muted-foreground">Después de tocar &quot;Ya transferí&quot;:</h2>
      <Card className="space-y-2">
        <div className="flex items-center gap-2">
          <HourglassIcon className="size-5 text-yellow-700" aria-hidden="true" />
          <p className="font-semibold text-brand-navy">Avisaste tu pago</p>
          <Badge tone="yellow" className="ml-auto">
            Pago informado
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {TEACHER_PROFILE.firstName} tiene hasta {BOOKING_CONFIRM_WINDOW_HOURS} h para confirmarlo (y nunca después del inicio de la clase). Mientras tanto
          tu lugar sigue guardado. Te avisamos por email cuando lo confirme.
        </p>
        <p className="text-sm text-muted-foreground">
          Comprobante: <span className="font-medium text-foreground">comprobante.pdf</span> (180 KB)
        </p>
      </Card>

      <div className="mt-5 space-y-2">
        <DesignNote>
          plazos de BR-06 ({BOOKING_PAYMENT_WINDOW_MINUTES} min, nunca más allá de 2 h antes del inicio) y BR-12 ({BOOKING_CONFIRM_WINDOW_HOURS} h). Están por
          confirmar (D-02). Si el plazo vence, la pantalla muestra &quot;Se liberó el lugar&quot; y un botón para volver al perfil.
        </DesignNote>
        <DesignNote>
          el alias y el titular solo se muestran mientras la reserva está pendiente de pago o con pago informado (BR-20). No aparecen en el perfil
          público ni en la búsqueda.
        </DesignNote>
        <DesignNote>
          &quot;Copiar monto&quot; copia el número sin puntos ni signo (<code>{plainPesos(amount)}</code>) para pegarlo directo en la app del banco.
        </DesignNote>
        <DesignNote>esta pantalla nunca muestra anuncios, tampoco en el plan Gratis (BR-23).</DesignNote>
        <DesignNote>el link de la videollamada lo pega el profesor (D-03, propuesta) y se muestra en &quot;Mis reservas&quot; cuando la reserva queda confirmada.</DesignNote>
      </div>
    </div>
  );
}
