import { formatArs } from "@estudioya/shared";
import { CheckIcon, CreditCardIcon } from "lucide-react";
import Link from "next/link";
import { MY_SUBSCRIPTION, PLANS } from "../_data";
import { Badge, Card, DesignNote, PageTitle, formatDay } from "../_components/ui";

export const metadata = { title: "Mi plan" };

const STATUS = {
  PENDING: { label: "Activando", tone: "yellow" },
  ACTIVE: { label: "Activo", tone: "green" },
  PAST_DUE: { label: "Pago pendiente", tone: "yellow" },
  CANCELLED: { label: "Dado de baja", tone: "neutral" },
  EXPIRED: { label: "Vencido", tone: "neutral" },
} as const;

const PAYMENT_STATUS = {
  APPROVED: { label: "Aprobado", tone: "green" },
  REJECTED: { label: "Rechazado", tone: "red" },
} as const;

export default function MiPlanMockupPage() {
  const sub = MY_SUBSCRIPTION;
  const plan = PLANS.find((p) => p.code === sub.planCode)!;
  const pro = PLANS.find((p) => p.code === "PRO")!;
  const status = STATUS[sub.status];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageTitle title="Mi plan" />

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-bold text-brand-navy">EstudioYA {plan.name}</h2>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatArs(sub.priceCents)} por mes · se renueva el {formatDay(sub.currentPeriodEnd).toLowerCase()}
        </p>
        <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
          <CreditCardIcon className="size-4" aria-hidden="true" /> Se cobra con Mercado Pago
        </p>

        <h3 className="mt-5 mb-2 text-sm font-semibold">Incluye</h3>
        <ul className="space-y-1.5 text-sm">
          {plan.highlights
            .filter((h) => h.included !== false)
            .map((h) => (
              <li key={h.text} className="flex items-start gap-2">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden="true" />
                <span>
                  {h.text}
                  {h.note && <span className="text-muted-foreground"> · {h.note}</span>}
                </span>
              </li>
            ))}
        </ul>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link href="/mockups/planes" className="rounded-lg bg-brand-orange-strong px-4 py-2 text-center text-sm font-semibold text-white hover:opacity-90">
            Pasarme a {pro.name}
          </Link>
          <button type="button" className="rounded-lg px-4 py-2 text-sm font-medium text-destructive hover:bg-red-50">
            Dar de baja
          </button>
        </div>
      </Card>

      <Card className="border-dashed">
        <h2 className="mb-1 font-semibold text-brand-navy">Si das de baja el plan</h2>
        <p className="text-sm text-muted-foreground">
          No se te cobra más y seguís con {plan.name} hasta el {formatDay(sub.currentPeriodEnd).toLowerCase()}. Después pasás al plan Gratis. Tus
          reservas no cambian.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
            Confirmar baja
          </button>
          <button type="button" className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted">
            Seguir con {plan.name}
          </button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">(Confirmación que aparece al tocar &quot;Dar de baja&quot;.)</p>
      </Card>

      <section aria-labelledby="historial">
        <h2 id="historial" className="mb-3 text-lg font-semibold text-brand-navy">
          Historial de cobros
        </h2>
        <Card className="p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  Fecha
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Monto
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Estado
                </th>
              </tr>
            </thead>
            <tbody>
              {sub.payments.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="px-5 py-3">{formatDay(p.paidAt)}</td>
                  <td className="px-5 py-3">{formatArs(p.amountCents)}</td>
                  <td className="px-5 py-3">
                    <Badge tone={PAYMENT_STATUS[p.status].tone}>{PAYMENT_STATUS[p.status].label}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <div className="space-y-2">
        <DesignNote>
          si un cobro falla, arriba de todo aparece &quot;No pudimos cobrar tu plan&quot; con un botón para actualizar el medio de pago en Mercado
          Pago. Hay 3 días de gracia antes de perder los beneficios (estado <code>PAST_DUE</code>, por confirmar).
        </DesignNote>
        <DesignNote>
          el texto de la baja y el &quot;botón de baja&quot; tienen que cumplir lo que diga el abogado (PM-03, D-06). Las facturas de la suscripción
          dependen del contador (D-05).
        </DesignNote>
        <DesignNote>
          un alumno sin plan pago ve acá una invitación a los planes en lugar de esta pantalla. La implementa FE-17.
        </DesignNote>
      </div>
    </div>
  );
}
