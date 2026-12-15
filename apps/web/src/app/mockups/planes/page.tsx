import { formatArs } from "@estudioya/shared";
import { CheckIcon, MinusIcon, SparklesIcon } from "lucide-react";
import { PLANS } from "../_data";
import { Badge, Card, DesignNote, PageTitle } from "../_components/ui";
import { cn } from "@/lib/utils";

export const metadata = { title: "Planes" };

export default function PlanesMockupPage() {
  return (
    <div>
      <PageTitle title="Planes" description="Reservar clases es y va a seguir siendo gratis. Los planes suman material para estudiar por tu cuenta." />

      <div className="mb-6 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-900">
        Buscar profesores, reservar, pagarle la clase al profesor y dejar reseñas está incluido en todos los planes. EstudioYA no cobra comisión
        por las clases.
      </div>

      <ul className="grid gap-4 md:grid-cols-3">
        {PLANS.map((plan) => {
          const featured = plan.code === "PRO";
          return (
            <li key={plan.code}>
              <Card className={cn("flex h-full flex-col", featured && "border-2 border-brand-orange-strong")}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-brand-navy">{plan.name}</h2>
                  {featured && (
                    <Badge tone="orange">
                      <SparklesIcon className="size-3" aria-hidden="true" /> Para exámenes
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">{plan.tagline}</p>
                <p className="mt-4 mb-4">
                  {plan.priceCents === 0 ? (
                    <span className="text-3xl font-bold text-brand-navy">Gratis</span>
                  ) : (
                    <>
                      <span className="text-3xl font-bold text-brand-navy">{formatArs(plan.priceCents)}</span>
                      <span className="text-sm text-muted-foreground"> / mes</span>
                      <span className="block text-xs text-muted-foreground">Precio de ejemplo (D-09)</span>
                    </>
                  )}
                </p>
                <ul className="flex-1 space-y-2 text-sm">
                  {plan.highlights.map((h) => (
                    <li key={h.text} className={cn("flex items-start gap-2", h.included === false && "text-muted-foreground")}>
                      {h.included === false ? (
                        <MinusIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <CheckIcon className={cn("mt-0.5 size-4 shrink-0", h.included === true ? "text-green-700" : "text-yellow-700")} aria-hidden="true" />
                      )}
                      <span>
                        <span className="sr-only">{h.included === false ? "No incluye: " : "Incluye: "}</span>
                        {h.text}
                        {h.note && <span className="text-muted-foreground"> · {h.note}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                {plan.code === "FREE" ? (
                  <p className="mt-5 rounded-lg bg-muted py-2.5 text-center text-sm font-medium text-muted-foreground">Tu plan actual</p>
                ) : (
                  <button
                    type="button"
                    className={cn(
                      "mt-5 w-full rounded-lg py-2.5 text-sm font-semibold hover:opacity-90",
                      featured ? "bg-brand-orange-strong text-white" : "bg-brand-navy text-white",
                    )}
                  >
                    Suscribirme a {plan.name}
                  </button>
                )}
              </Card>
            </li>
          );
        })}
      </ul>

      <section className="mt-8 grid gap-4 text-sm md:grid-cols-3">
        <div>
          <h3 className="font-semibold text-brand-navy">¿Cómo se paga?</h3>
          <p className="text-muted-foreground">Con Mercado Pago, todos los meses de forma automática.</p>
        </div>
        <div>
          <h3 className="font-semibold text-brand-navy">¿Puedo darme de baja?</h3>
          <p className="text-muted-foreground">Cuando quieras, desde &quot;Mi plan&quot;. Seguís con los beneficios hasta el final del mes pago.</p>
        </div>
        <div>
          <h3 className="font-semibold text-brand-navy">¿Y las clases?</h3>
          <p className="text-muted-foreground">Las pagás aparte, directo al profesor por transferencia, tengas el plan que tengas.</p>
        </div>
      </section>

      <div className="mt-8 space-y-2">
        <DesignNote>
          precios de ejemplo según la hipótesis de PLANES §3 (Plus menos que media hora y Pro menos que una hora de clase al precio mínimo). Se
          definen en D-09 y se validan con la encuesta de PM-07. En la pantalla real vienen de la API (<code>subscription_plans</code>).
        </DesignNote>
        <DesignNote>
          beneficios de PLANES §2 (⛔ D-10). Plus se vende recién cuando haya contenido (etapa 3) y Pro cuando exista el chat posclase (etapa 4):
          hasta entonces el botón dice &quot;Próximamente&quot;.
        </DesignNote>
        <DesignNote>
          ¿Agregamos el Pase Examen (Pro por 30 días, pago único) y la prueba gratis de 7 días? ⛔ D-13. Si se aprueban, van como una tarjeta
          debajo de la tabla.
        </DesignNote>
        <DesignNote>
          &quot;Suscribirme&quot; lleva al checkout de Mercado Pago. Al volver, se muestra &quot;Activando tu plan…&quot; hasta que la API lo confirma
          con el webhook (BR-19): nunca se activa solo por volver del checkout.
        </DesignNote>
      </div>
    </div>
  );
}
