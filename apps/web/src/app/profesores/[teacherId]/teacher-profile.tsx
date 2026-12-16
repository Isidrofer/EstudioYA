"use client";

/**
 * Perfil público de un profesor (FE-06): datos, estadísticas, bio, materias con precios, reseñas y
 * horarios disponibles. Lo abre "Ver perfil" desde /buscar (FE-05); la reserva llega con FE-10.
 * Usa `GET /teachers/:teacherId`, `/reviews` y `/availability`.
 * Nunca muestra alias ni datos de cobro (BR-20): ninguno de esos DTOs los trae.
 */
import { formatArs } from "@estudioya/shared";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  BuildingIcon,
  ClockIcon,
  GraduationCapIcon,
  MonitorIcon,
  StarIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { TEACHER_TYPE_LABEL } from "@/components/teachers/labels";
import { Rating } from "@/components/teachers/rating";
import { TeacherAvatar } from "@/components/teachers/teacher-avatar";
import { useFaculties } from "@/hooks/use-catalog";
import { useTeacherProfile } from "@/hooks/use-teachers";
import { isApiError } from "@/lib/api";
import { AvailableSlots } from "./available-slots";
import { TeacherReviews } from "./teacher-reviews";

/** Ancho de la página: dos columnas en escritorio (contenido + horarios), una en celular. */
const PAGE = "mx-auto max-w-6xl px-4 py-10";

function BackLink() {
  const router = useRouter();
  return (
    <button
      type="button"
      // Vuelve a la búsqueda con sus filtros; si se entró directo por el link, va a /buscar.
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/buscar"))}
      className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeftIcon className="size-4" aria-hidden="true" />
      Volver a la búsqueda
    </button>
  );
}

function ProfileSkeleton() {
  return (
    <div aria-busy="true" aria-label="Cargando perfil…" className="space-y-6">
      <div className="flex gap-5 rounded-xl border border-border bg-white p-6">
        <div className="size-28 animate-pulse rounded-full bg-muted" />
        <div className="flex-1 space-y-3">
          <div className="h-7 w-1/2 animate-pulse rounded bg-muted" />
          <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
          <div className="h-4 w-1/4 animate-pulse rounded bg-muted" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <div className="h-32 animate-pulse rounded-xl bg-muted" />
          <div className="h-48 animate-pulse rounded-xl bg-muted" />
        </div>
        <div className="h-72 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}

export default function TeacherProfile({ teacherId }: { teacherId: string }) {
  const profile = useTeacherProfile(teacherId);
  const faculties = useFaculties();
  const facultyName = (id: string) => faculties.data?.find((f) => f.id === id)?.name;

  if (profile.isPending) {
    return (
      <div className={PAGE}>
        <BackLink />
        <ProfileSkeleton />
      </div>
    );
  }

  if (profile.isError) {
    // 404: no existe o no está aprobado. 400: el id del link no tiene formato válido.
    const notFound =
      isApiError(profile.error) && (profile.error.status === 404 || profile.error.status === 400);
    return (
      <div className={PAGE}>
        <BackLink />
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-xl border border-border bg-muted/40 p-10 text-center"
        >
          <p className="font-medium text-brand-navy">
            {notFound ? "Este profesor no está disponible." : "No pudimos cargar el perfil."}
          </p>
          <p className="text-sm text-muted-foreground">
            {notFound
              ? "Puede que el link esté mal o que el profe ya no dé clases en EstudioYA."
              : "Revisá tu conexión e intentá de nuevo."}
          </p>
          {notFound ? (
            <Link href="/buscar" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Buscar otros profes
            </Link>
          ) : (
            <Button variant="outline" size="sm" onClick={() => profile.refetch()}>
              Reintentar
            </Button>
          )}
        </div>
      </div>
    );
  }

  const t = profile.data;
  const name = `${t.firstName} ${t.lastName}`;
  const hoursTaught = Math.floor(t.minutesTaught / 60);
  const stats = [
    { label: "Horas dictadas", value: `${hoursTaught} h`, icon: ClockIcon },
    {
      label: t.ratingCount === 1 ? "1 reseña" : `${t.ratingCount} reseñas`,
      value: t.ratingCount > 0 ? t.ratingAvg.toFixed(1).replace(".", ",") : "Nuevo",
      icon: StarIcon,
    },
    // La tasa de cancelación no se muestra: es una pregunta abierta en docs/MOCKUPS.md.
    {
      label: t.subjects.length === 1 ? "Materia" : "Materias",
      value: String(t.subjects.length),
      icon: BookOpenIcon,
    },
  ];

  return (
    <div className={PAGE}>
      <BackLink />

      {/*
        En celular la columna principal se "disuelve" (`contents`) para que los horarios queden
        después de las materias y antes de las reseñas. En escritorio van a la derecha, fijos.
      */}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="contents lg:block lg:min-w-0 lg:space-y-6">
          <section className="flex flex-col gap-5 rounded-xl border border-border bg-white p-6 shadow-sm sm:flex-row sm:items-center">
            <TeacherAvatar name={name} url={t.avatarUrl} size="xl" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-2xl font-bold text-brand-navy md:text-3xl">{name}</h1>
                <Rating avg={t.ratingAvg} count={t.ratingCount} />
              </div>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                <li className="flex items-center gap-1.5">
                  <GraduationCapIcon className="size-4 shrink-0" aria-hidden="true" />
                  {TEACHER_TYPE_LABEL[t.type]}
                  {t.careerName && ` · ${t.careerName}`}
                  {t.graduationYear && ` (${t.graduationYear})`}
                </li>
                {t.faculty && (
                  <li className="flex items-center gap-1.5">
                    <BuildingIcon className="size-4 shrink-0" aria-hidden="true" />
                    {t.faculty.name}
                  </li>
                )}
                <li className="flex items-center gap-1.5">
                  <MonitorIcon className="size-4 shrink-0" aria-hidden="true" />
                  Clases virtuales por videollamada
                </li>
              </ul>
            </div>
          </section>

          <dl className="grid grid-cols-3 gap-3 text-center">
            {stats.map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className="flex flex-col-reverse rounded-xl border border-border bg-white p-3 shadow-sm"
              >
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-lg font-bold text-brand-navy">
                  <Icon className="mx-auto mb-1 size-5 text-brand-orange" aria-hidden="true" />
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          {t.bio && (
            <section className="rounded-xl border border-border bg-white p-6 shadow-sm">
              <h2 className="mb-2 text-lg font-semibold text-brand-navy">Sobre mí</h2>
              <p className="text-sm leading-relaxed whitespace-pre-line">{t.bio}</p>
            </section>
          )}

          <section className="rounded-xl border border-border bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold text-brand-navy">
              Materias y precios por hora
            </h2>
            {t.subjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no cargó materias.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border text-xs text-muted-foreground uppercase">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Materia
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">
                        Individual
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Grupal (por alumno)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.subjects.map((s) => (
                      <tr key={s.subjectId} className="border-b border-border last:border-0">
                        <td className="py-3 pr-4">
                          <span className="font-medium">{s.subjectName}</span>
                          {facultyName(s.facultyId) && (
                            <span className="block text-xs text-muted-foreground">
                              {facultyName(s.facultyId)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-right font-semibold text-brand-navy">
                          {s.individualPriceCents !== null
                            ? formatArs(s.individualPriceCents)
                            : "—"}
                        </td>
                        <td className="py-3 text-right font-semibold text-brand-navy">
                          {s.groupPriceCents !== null ? formatArs(s.groupPriceCents) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="max-lg:order-2">
            <TeacherReviews teacherId={t.id} ratingAvg={t.ratingAvg} ratingCount={t.ratingCount} />
          </div>
        </div>

        <aside className="max-lg:order-1 lg:sticky lg:top-20 lg:self-start">
          <AvailableSlots teacherId={t.id} />
        </aside>
      </div>
    </div>
  );
}
