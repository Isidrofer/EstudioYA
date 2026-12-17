"use client";

/**
 * "Mi perfil de profesor" (FE-21): lo que el profe aprobado puede cambiar de su perfil público.
 *  - Aviso "Te falta…" según `missingForBookings` (materias, datos de cobro, aprobación), o que ya
 *    recibe reservas con link a su perfil público.
 *  - Foto, "Sobre mí" (bio y consultas posclase) y materias con precios.
 *  - Datos verificados (tipo, facultad, carrera, egreso): solo lectura, se cambian por soporte.
 * El alias y el titular se cargan en Cobros (FE-19). El acceso lo decide la API: `404` sin perfil
 * de profesor, `409` con la solicitud sin aprobar; un perfil suspendido se ve pero no se edita (`403`).
 */
import type { TeacherOwnProfileDto } from "@estudioya/shared";
import {
  BanIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  ClockIcon,
  ExternalLinkIcon,
  StarIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { NotATeacher } from "@/components/teachers/not-a-teacher";
import { TEACHER_TYPE_LABEL } from "@/components/teachers/labels";
import { Button, buttonVariants } from "@/components/ui/button";
import { useMyTeacherProfile } from "@/hooks/use-teacher-profile";
import { isApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Panel } from "../quiero-ser-profesor/fields";
import { AboutSection } from "./about-section";
import { AvatarSection } from "./avatar-section";
import { SubjectsSection } from "./subjects-section";

const MISSING: Record<
  TeacherOwnProfileDto["missingForBookings"][number],
  { text: string; href?: string; action?: string }
> = {
  APPROVAL: { text: "Que tu perfil vuelva a estar activo. Escribinos a soporte." },
  SUBJECTS: { text: "Al menos una materia con precio.", href: "#materias", action: "Agregar materia" },
  PAYMENT_INFO: {
    text: "Tu alias y el titular de la cuenta, para que te transfieran.",
    href: "/cobros",
    action: "Cargar datos de cobro",
  },
};

function StatusBanner({ profile }: { profile: TeacherOwnProfileDto }) {
  if (profile.status === "SUSPENDED") {
    return (
      <div role="status" className="flex gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-900">
        <BanIcon className="size-5 shrink-0" aria-hidden="true" />
        <p>
          <strong>Tu perfil de profesor está suspendido.</strong> No aparece en las búsquedas ni
          recibe reservas, y no podés editarlo. Si creés que es un error, escribinos a soporte.
        </p>
      </div>
    );
  }
  if (profile.canReceiveBookings) {
    return (
      <div
        role="status"
        className="flex flex-col gap-3 rounded-xl bg-green-50 p-4 text-sm text-green-900 sm:flex-row sm:items-center"
      >
        <CheckCircle2Icon className="size-5 shrink-0" aria-hidden="true" />
        <p className="flex-1">
          <strong>Tu perfil está publicado y puede recibir reservas.</strong> Los alumnos ven tus
          materias y reservan en los horarios de tu agenda.
        </p>
        <Link
          href={`/profesores/${profile.id}`}
          className={cn(buttonVariants({ variant: "outline" }), "bg-white")}
        >
          <ExternalLinkIcon aria-hidden="true" /> Ver mi perfil público
        </Link>
      </div>
    );
  }
  return (
    <div role="status" className="rounded-xl bg-yellow-100 p-4 text-sm text-yellow-900">
      <p className="flex items-center gap-2 font-semibold">
        <CircleAlertIcon className="size-5 shrink-0" aria-hidden="true" /> Te falta esto para
        recibir reservas:
      </p>
      <ul className="mt-2 space-y-2 pl-7">
        {profile.missingForBookings.map((m) => {
          const item = MISSING[m];
          return (
            <li key={m} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{item.text}</span>
              {item.href && (
                <Link href={item.href} className="font-semibold underline underline-offset-2">
                  {item.action}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Stats({ profile }: { profile: TeacherOwnProfileDto }) {
  const hours = Math.floor(profile.minutesTaught / 60);
  const items = [
    {
      icon: <StarIcon />,
      label: "Puntuación",
      value:
        profile.ratingCount > 0
          ? `${profile.ratingAvg.toLocaleString("es-AR", { maximumFractionDigits: 1 })} (${profile.ratingCount} ${profile.ratingCount === 1 ? "reseña" : "reseñas"})`
          : "Sin reseñas",
    },
    { icon: <ClockIcon />, label: "Horas dictadas", value: `${hours} h` },
    {
      icon: <XCircleIcon />,
      label: "Cancelaciones",
      value: `${Math.round(profile.cancellationRate * 100)} %`,
    },
  ];
  return (
    <dl className="grid grid-cols-3 gap-2 sm:gap-3">
      {items.map((it) => (
        <div key={it.label} className="rounded-xl border border-border bg-white p-3 shadow-sm sm:p-4">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
            <span aria-hidden="true" className="hidden sm:inline">
              {it.icon}
            </span>
            {it.label}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-brand-navy sm:text-base">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function VerifiedData({ profile }: { profile: TeacherOwnProfileDto }) {
  const rows = [
    { label: "Tipo de profesor", value: TEACHER_TYPE_LABEL[profile.type] },
    { label: "Facultad", value: profile.faculty?.name ?? "—" },
    { label: "Carrera", value: profile.careerName ?? "—" },
    ...(profile.graduationYear
      ? [{ label: "Año de egreso", value: String(profile.graduationYear) }]
      : []),
  ];
  return (
    <Panel>
      <section aria-labelledby="datos-verificados">
        <h2 id="datos-verificados" className="font-semibold text-brand-navy">
          Datos verificados
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Los revisamos con tu documentación. Para cambiarlos, escribinos a soporte.
        </p>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          {rows.map((r) => (
            <div key={r.label}>
              <dt className="text-xs text-muted-foreground">{r.label}</dt>
              <dd className="font-medium">{r.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </Panel>
  );
}

export default function TeacherProfileEditor() {
  const query = useMyTeacherProfile();

  if (query.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label="Cargando tu perfil…"
        className="mx-auto max-w-3xl space-y-4 px-4 py-10"
      >
        <div className="h-10 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="h-20 animate-pulse rounded-xl bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (query.isError) {
    const status = isApiError(query.error) ? query.error.status : 0;
    if (status === 404 || status === 409) {
      return (
        <NotATeacher
          title="Mi perfil de profesor"
          underReview={status === 409}
          underReviewText="Vas a poder editar tu perfil, tus materias y tus precios cuando aprobemos tu solicitud."
        />
      );
    }
    return (
      <div role="alert" className="mx-auto max-w-xl space-y-3 px-4 py-16 text-center">
        <p className="text-muted-foreground">No pudimos cargar tu perfil.</p>
        <Button variant="outline" onClick={() => query.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }

  const profile = query.data;
  const readOnly = profile.status !== "APPROVED";

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold text-brand-navy">Mi perfil de profesor</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Esto es lo que ven los alumnos cuando te buscan.
        </p>
      </div>
      <StatusBanner profile={profile} />
      <Stats profile={profile} />
      <AvatarSection profile={profile} disabled={readOnly} />
      <AboutSection profile={profile} disabled={readOnly} />
      <SubjectsSection profile={profile} disabled={readOnly} />
      <VerifiedData profile={profile} />
    </div>
  );
}
