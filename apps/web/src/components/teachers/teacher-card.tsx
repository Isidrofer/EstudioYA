import { formatArs, type TeacherCardDto, type TeacherSubjectOfferDto } from "@estudioya/shared";
import { BuildingIcon, GraduationCapIcon, MonitorIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { MODALITY_LABEL, TEACHER_TYPE_LABEL } from "./labels";
import { Rating } from "./rating";
import { TeacherAvatar } from "./teacher-avatar";

/** Materias que se muestran como etiqueta antes de resumir el resto en "+N". */
const MAX_SUBJECT_BADGES = 4;

export const teacherProfileHref = (teacherId: string) => `/profesores/${teacherId}`;

/** Precio más bajo de una columna entre las ofertas dadas, o null si ninguna la ofrece. */
function lowest(
  offers: TeacherSubjectOfferDto[],
  key: "individualPriceCents" | "groupPriceCents",
): number | null {
  const prices = offers.map((o) => o[key]).filter((p): p is number => p !== null);
  return prices.length ? Math.min(...prices) : null;
}

/**
 * Tarjeta de profesor de la búsqueda (FE-05). Recibe un `TeacherCardDto` tal como lo devuelve
 * `GET /teachers`. `focus` indica la materia o facultad filtrada: sus materias van primero y los
 * precios "desde" se calculan solo con ellas.
 */
export function TeacherCard({
  teacher,
  focus,
}: {
  teacher: TeacherCardDto;
  focus?: { subjectId?: string; facultyId?: string };
}) {
  const name = `${teacher.firstName} ${teacher.lastName}`;
  const href = teacherProfileHref(teacher.id);

  const matches = (s: TeacherSubjectOfferDto) =>
    (!focus?.subjectId || s.subjectId === focus.subjectId) &&
    (!focus?.facultyId || s.facultyId === focus.facultyId);
  const relevant = teacher.subjects.filter(matches);
  // Si el filtro no coincide con ninguna (no debería pasar), se usan todas.
  const priced = relevant.length ? relevant : teacher.subjects;
  const ordered = [...relevant, ...teacher.subjects.filter((s) => !matches(s))];
  const shown = ordered.slice(0, MAX_SUBJECT_BADGES);
  const hidden = ordered.length - shown.length;

  const individual = lowest(priced, "individualPriceCents");
  const group = lowest(priced, "groupPriceCents");

  return (
    <article className="group flex flex-col gap-4 rounded-xl border border-border bg-white p-5 shadow-sm transition-shadow hover:shadow-md sm:flex-row">
      <TeacherAvatar name={name} url={teacher.avatarUrl} size="lg" />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-lg font-semibold text-brand-navy">
            <Link href={href} className="hover:underline">
              {name}
            </Link>
          </h2>
          <Rating avg={teacher.ratingAvg} count={teacher.ratingCount} />
        </div>

        <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <GraduationCapIcon className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {TEACHER_TYPE_LABEL[teacher.type]}
              {teacher.careerName && ` · ${teacher.careerName}`}
            </span>
          </li>
          {teacher.faculty && (
            <li className="flex items-center gap-1.5">
              <BuildingIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>{teacher.faculty.name}</span>
            </li>
          )}
        </ul>

        {teacher.bioSummary && (
          <p className="mt-3 line-clamp-2 text-sm text-foreground/90">{teacher.bioSummary}</p>
        )}

        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Materias que enseña">
          {shown.map((s) => (
            <li key={s.subjectId}>
              <Badge tone={matches(s) && focus?.subjectId ? "navy" : "neutral"}>
                {s.subjectName}
              </Badge>
            </li>
          ))}
          {hidden > 0 && (
            <li>
              <Badge>
                +{hidden} {hidden === 1 ? "materia" : "materias"}
              </Badge>
            </li>
          )}
        </ul>

        {teacher.modalities.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Modalidad">
            {teacher.modalities.map((m) => (
              <li key={m}>
                <Badge tone="green">
                  {m === "ONLINE" ? (
                    <MonitorIcon className="size-3" aria-hidden="true" />
                  ) : (
                    <UsersIcon className="size-3" aria-hidden="true" />
                  )}
                  {MODALITY_LABEL[m]}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex shrink-0 flex-row items-end justify-between gap-3 border-t border-border pt-4 sm:w-44 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
        <dl className="space-y-1 text-left sm:text-right">
          {individual !== null && (
            <div>
              <dt className="text-xs text-muted-foreground">Individual desde</dt>
              <dd>
                <span className="text-lg font-bold text-brand-navy">{formatArs(individual)}</span>
                <span className="text-sm text-muted-foreground">/h</span>
              </dd>
            </div>
          )}
          {group !== null && (
            <div>
              <dt className="text-xs text-muted-foreground">Grupal desde</dt>
              <dd>
                <span className="font-semibold text-brand-navy">{formatArs(group)}</span>
                <span className="text-xs text-muted-foreground">/h por alumno</span>
              </dd>
            </div>
          )}
        </dl>
        <Link
          href={href}
          className={cn(
            buttonVariants({ size: "lg" }),
            "bg-brand-orange-strong px-4 font-semibold text-white hover:opacity-90",
          )}
        >
          Ver perfil<span className="sr-only"> de {name}</span>
        </Link>
      </div>
    </article>
  );
}
