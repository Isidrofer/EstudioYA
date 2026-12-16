import { EyeIcon, FileTextIcon, FlagIcon, LockIcon, PenLineIcon } from "lucide-react";
import Link from "next/link";
import { CONTENT_KIND_LABEL, LIBRARY, PLANS, SUBJECTS, type FeatureKey } from "../_data";
import { Badge, Card, DesignNote, PageTitle } from "../_components/ui";

export const metadata = { title: "Biblioteca" };

/** Lo que devolvería `GET /me/entitlements` para un alumno con plan Gratis (SUB-04). */
const MY_FEATURES: FeatureKey[] = PLANS.find((p) => p.code === "FREE")!.features;

/** Plan más barato que incluye la clave, para el texto del candado. */
const cheapestPlanWith = (key: FeatureKey) => PLANS.find((p) => p.features.includes(key))!.name;

export default function BibliotecaMockupPage() {
  const subjectId = "s1";
  const items = LIBRARY.filter((c) => c.subjectId === subjectId);

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Biblioteca" description="Apuntes, guías y modelos de examen por materia, escritos por profesores de EstudioYA." />

      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="materia" className="mb-1 block text-sm font-medium">
            Materia
          </label>
          <select id="materia" defaultValue={subjectId} className="w-full rounded-lg border border-input bg-white px-3 py-2 text-sm">
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div role="tablist" aria-label="Tipo de material" className="inline-flex rounded-lg bg-muted p-1 text-sm">
          <button role="tab" aria-selected="true" className="rounded-md bg-white px-3 py-1.5 font-semibold shadow-sm">
            Todo
          </button>
          <button role="tab" aria-selected="false" className="rounded-md px-3 py-1.5 text-muted-foreground">
            Material
          </button>
          <button role="tab" aria-selected="false" className="rounded-md px-3 py-1.5 text-muted-foreground">
            Exámenes
          </button>
        </div>
      </div>

      <div className="mb-6 flex flex-col gap-3 rounded-xl bg-brand-navy p-5 text-white sm:flex-row sm:items-center">
        <p className="flex-1 text-sm">
          Con tu plan Gratis ves las primeras páginas de cada material. Con <strong>Plus</strong> lo ves completo y con <strong>Pro</strong> sumás
          las soluciones de los exámenes.
        </p>
        <Link href="/mockups/planes" className="rounded-lg bg-brand-orange-strong px-4 py-2 text-center text-sm font-semibold text-white hover:opacity-90">
          Ver planes
        </Link>
      </div>

      <ul className="space-y-3">
        {items.map((c) => {
          const unlocked = MY_FEATURES.includes(c.requires);
          const isExam = c.kind === "EXAM" || c.kind === "SOLUTION";
          return (
            <li key={c.id}>
              <Card>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted" aria-hidden="true">
                    <FileTextIcon className="size-6 text-brand-navy" />
                  </span>
                  <div className="flex-1">
                    <div className="mb-1 flex flex-wrap gap-2">
                      <Badge tone={isExam ? "orange" : "neutral"}>{CONTENT_KIND_LABEL[c.kind]}</Badge>
                      {!unlocked && (
                        <Badge tone="navy">
                          <LockIcon className="size-3" aria-hidden="true" /> {cheapestPlanWith(c.requires)}
                        </Badge>
                      )}
                    </div>
                    <h2 className="font-semibold text-brand-navy">{c.title}</h2>
                    <p className="mt-1 flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
                      <PenLineIcon className="size-3.5" aria-hidden="true" /> {c.author}
                      {c.author !== "Equipo EstudioYA" && <Badge tone="green">Autor</Badge>}
                      <span>· {c.pages} páginas</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
                    {unlocked ? (
                      <button type="button" className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white">
                        Abrir
                      </button>
                    ) : (
                      <>
                        <button type="button" className="inline-flex items-center gap-1 rounded-lg border border-border px-4 py-2 text-sm font-medium">
                          <EyeIcon className="size-4" aria-hidden="true" /> Vista previa ({c.previewPages} de {c.pages} pág.)
                        </button>
                        <Link href="/mockups/planes" className="text-sm font-medium text-brand-orange-strong hover:underline">
                          Desbloquear con {cheapestPlanWith(c.requires)}
                        </Link>
                      </>
                    )}
                    <button type="button" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline">
                      <FlagIcon className="size-3" aria-hidden="true" /> Reportar
                    </button>
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>

      <div className="mt-6 space-y-2">
        <DesignNote>
          el acceso lo decide la API por clave de beneficio (<code>content.full</code>, <code>exams.statements</code>, <code>exams.solutions</code>,
          BR-21). Esta pantalla solo muestra el candado con el plan más barato que la incluye; nunca pregunta &quot;¿es Pro?&quot;.
        </DesignNote>
        <DesignNote>
          la vista previa muestra las primeras páginas de cada material, también los modelos de examen. ¿Mostramos la vista previa de las
          soluciones o solo el enunciado? (PLANES §2).
        </DesignNote>
        <DesignNote>
          origen del contenido: equipo + profesores con revisión del admin (D-11, decidido). La insignia &quot;Autor&quot; lleva al perfil del profesor.
          &quot;Reportar&quot; abre el motivo (derechos de autor, error, contenido inapropiado). La implementa FE-18.
        </DesignNote>
      </div>
    </div>
  );
}
