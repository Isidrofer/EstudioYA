import { BOOKING_CONFIRM_WINDOW_HOURS, formatArs } from "@estudioya/shared";
import { CalendarIcon, CheckIcon, FileTextIcon, HourglassIcon, RotateCcwIcon, WalletIcon, XIcon } from "lucide-react";
import { TEACHER_PAYMENT_INFO, TEACHER_PENDING_PAYMENTS, TEACHER_PENDING_REFUNDS } from "../_data";
import { Avatar, Badge, CLASS_TYPE_LABEL, Card, DesignNote, PageTitle, formatDateTime, formatTime } from "../_components/ui";

export const metadata = { title: "Cobros del profesor" };

const inputClass =
  "w-full rounded-lg border border-input bg-white px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const formatKb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;

function PaymentInfoForm() {
  return (
    <Card>
      <h2 className="mb-1 flex items-center gap-2 font-semibold text-brand-navy">
        <WalletIcon className="size-5" aria-hidden="true" /> Datos de cobro
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Tus alumnos te transfieren directo a esta cuenta. Sin estos datos no podés recibir reservas.
      </p>
      <form className="grid gap-4 sm:grid-cols-2" aria-label="Datos de cobro">
        <div>
          <label htmlFor="alias" className="mb-1 block text-sm font-medium">
            Alias
          </label>
          <input id="alias" defaultValue={TEACHER_PAYMENT_INFO.paymentAlias} aria-describedby="alias-ayuda" className={`${inputClass} font-mono`} />
          <p id="alias-ayuda" className="mt-1 text-xs text-muted-foreground">
            De 6 a 20 caracteres: letras, números, punto y guion. Sirve el de cualquier banco o billetera.
          </p>
        </div>
        <div>
          <label htmlFor="titular" className="mb-1 block text-sm font-medium">
            Titular de la cuenta
          </label>
          <input id="titular" defaultValue={TEACHER_PAYMENT_INFO.paymentHolderName} aria-describedby="titular-ayuda" className={inputClass} />
          <p id="titular-ayuda" className="mt-1 text-xs text-muted-foreground">
            Tal como aparece cuando alguien te transfiere.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            No se muestran en tu perfil: solo los ve el alumno de una reserva que todavía no confirmaste.
          </p>
          <button type="button" className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
            Guardar
          </button>
        </div>
      </form>
    </Card>
  );
}

function RejectForm({ id }: { id: string }) {
  return (
    <form className="mt-4 space-y-3 rounded-lg bg-muted p-4" aria-label="Rechazar reserva">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">¿Por qué rechazás la reserva?</legend>
        <div className="space-y-1.5 text-sm">
          {["No me llegó la transferencia", "El monto no coincide", "No puedo dar la clase", "Otro motivo"].map((reason, i) => (
            <label key={reason} className="flex items-center gap-2">
              <input type="radio" name={`motivo-${id}`} defaultChecked={i === 0} /> {reason}
            </label>
          ))}
        </div>
      </fieldset>
      <textarea
        className={`${inputClass} min-h-16`}
        aria-label="Mensaje para el alumno"
        defaultValue="No me llegó la transferencia. Si la hiciste, escribime por el chat con el comprobante."
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
          Rechazar reserva
        </button>
        <button type="button" className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-white">
          Volver
        </button>
      </div>
      <p className="text-xs text-muted-foreground">El alumno ve el motivo y se libera el lugar.</p>
    </form>
  );
}

function PendingPaymentItem({ p, showReject }: { p: (typeof TEACHER_PENDING_PAYMENTS)[number]; showReject?: boolean }) {
  const reported = p.status === "PAYMENT_REPORTED";
  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <Avatar name={p.studentName} />
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-brand-navy">{p.studentName}</h3>
            <Badge tone="yellow">{reported ? "Pago informado" : "Sin aviso todavía"}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {p.subjectName} · {CLASS_TYPE_LABEL[p.classType]}
          </p>
          <p className="mt-1 flex items-center gap-1 text-sm">
            <CalendarIcon className="size-4 text-muted-foreground" aria-hidden="true" /> {formatDateTime(p.startsAt)}
          </p>
          <p className="mt-2 text-lg font-bold text-brand-navy">{formatArs(p.amountCents)}</p>
          {reported && p.paymentReportedAt && p.confirmDueAt && (
            <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
              <HourglassIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Avisó el {formatDateTime(p.paymentReportedAt)}. Confirmá antes del {formatDateTime(p.confirmDueAt)}.
            </p>
          )}
          {!reported && p.paymentDueAt && (
            <p className="mt-1 text-xs text-muted-foreground">
              Tiene hasta las {formatTime(p.paymentDueAt)} para transferir. Si ya ves la plata en tu cuenta, podés confirmar sin esperar el aviso.
            </p>
          )}
          {p.receipt ? (
            <button type="button" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-navy hover:underline">
              <FileTextIcon className="size-4" aria-hidden="true" /> Ver comprobante ({p.receipt.name}, {formatKb(p.receipt.sizeBytes)})
            </button>
          ) : (
            reported && <p className="mt-2 text-xs text-muted-foreground">Sin comprobante adjunto.</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
          <button
            type="button"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-brand-orange-strong px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            <CheckIcon className="size-4" aria-hidden="true" /> Me llegó, confirmar
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-border px-4 py-2 text-sm font-medium text-destructive hover:bg-red-50"
          >
            <XIcon className="size-4" aria-hidden="true" /> No me llegó
          </button>
        </div>
      </div>
      {showReject && <RejectForm id={p.id} />}
    </Card>
  );
}

export default function CobrosMockupPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageTitle
        title="Cobros"
        description="Tus alumnos te pagan por transferencia. Confirmá cada pago cuando lo veas en tu cuenta: recién ahí la clase queda confirmada."
      />

      <PaymentInfoForm />

      <section aria-labelledby="por-confirmar" className="space-y-3">
        <h2 id="por-confirmar" className="text-lg font-semibold text-brand-navy">
          Por confirmar ({TEACHER_PENDING_PAYMENTS.length})
        </h2>
        {TEACHER_PENDING_PAYMENTS.map((p, i) => (
          <PendingPaymentItem key={p.id} p={p} showReject={i === 1} />
        ))}
        <p className="text-xs text-muted-foreground">(El formulario de rechazo de la segunda tarjeta se abre al tocar &quot;No me llegó&quot;.)</p>
      </section>

      <section aria-labelledby="devoluciones" className="space-y-3">
        <h2 id="devoluciones" className="text-lg font-semibold text-brand-navy">
          Devoluciones pendientes ({TEACHER_PENDING_REFUNDS.length})
        </h2>
        {TEACHER_PENDING_REFUNDS.map((r) => (
          <Card key={r.id}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar name={r.studentName} />
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-brand-navy">{r.studentName}</h3>
                  <Badge tone="yellow">
                    <RotateCcwIcon className="size-3" aria-hidden="true" /> Devolución pendiente
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {r.subjectName} · {formatDateTime(r.startsAt)}
                </p>
                <p className="mt-1 text-sm">{r.reason}</p>
                <p className="mt-2 text-lg font-bold text-brand-navy">Devolver {formatArs(r.amountCents)}</p>
              </div>
              <button type="button" className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
                Marcar devolución hecha
              </button>
            </div>
          </Card>
        ))}
      </section>

      <div className="space-y-2">
        <DesignNote>
          &quot;Me llegó, confirmar&quot; también está disponible sin aviso del alumno (&quot;Ya transferí&quot; es opcional, ADR 0003 §3.1). Antes
          de confirmar se pide una segunda confirmación: &quot;¿Ves {"<monto>"} de {"<alumno>"} en tu cuenta?&quot;.
        </DesignNote>
        <DesignNote>
          plazo para confirmar: {BOOKING_CONFIRM_WINDOW_HOURS} h desde el aviso y nunca después del inicio de la clase (BR-12, por confirmar en D-02). Si llega el inicio sin
          confirmar, la reserva se cancela y cuenta como cancelación del profesor.
        </DesignNote>
        <DesignNote>
          <strong>Pregunta abierta:</strong> ¿a qué cuenta devuelve el profesor? Propuesta: a la misma desde la que recibió la transferencia (la ve en
          su banco) o pidiendo el alias por el chat. Hoy la base no guarda el alias del alumno (BR-13).
        </DesignNote>
        <DesignNote>
          el comprobante se abre en una pestaña nueva con un link temporal; solo lo ven este profesor y los admins. Avisos por email de &quot;pago
          informado&quot; y recordatorio antes de que venza el plazo: BE-06.
        </DesignNote>
        <DesignNote>
          esta pantalla podría ser una pestaña de la agenda o de &quot;Mis reservas&quot; del profesor. La implementa FE-19.
        </DesignNote>
      </div>
    </div>
  );
}
