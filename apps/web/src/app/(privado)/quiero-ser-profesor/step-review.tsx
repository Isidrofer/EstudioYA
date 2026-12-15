"use client";

import { CheckCircle2Icon, XCircleIcon } from "lucide-react";
import {
  DOCUMENT_LABELS,
  formatArs,
  type FacultyDto,
  type SubjectDto,
  type TeacherApplicationDto,
} from "@estudioya/shared";

export const TEACHER_TYPE_LABELS = {
  ADVANCED_STUDENT: "Estudiante avanzado",
  GRADUATE: "Graduado",
} as const;

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={ok ? "flex items-start gap-2" : "flex items-start gap-2 text-destructive"}>
      {ok ? (
        <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden="true" />
      ) : (
        <XCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      )}
      <span>{children}</span>
    </li>
  );
}

/** Paso 4: resumen de lo que se guardó y lo que falta antes de enviar. */
export default function StepReview({
  application,
  faculties,
  subjects,
  error,
}: {
  application: TeacherApplicationDto;
  faculties: FacultyDto[] | undefined;
  subjects: SubjectDto[] | undefined;
  error?: string;
}) {
  const facultyName = faculties?.find((f) => f.id === application.facultyId)?.name ?? "—";
  const subjectName = (id: string) => subjects?.find((s) => s.id === id)?.name ?? "Materia";
  const missing = application.missingDocuments;

  return (
    <div className="flex flex-col gap-5 text-sm">
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        <Check ok>Datos y presentación</Check>
        <Check ok={application.subjects.length > 0}>
          {application.subjects.length === 1
            ? "1 materia con precio"
            : `${application.subjects.length} materias con precio`}
        </Check>
        {missing.length === 0 ? (
          <Check ok>Documentación completa</Check>
        ) : (
          missing.map((kind) => (
            <Check key={kind} ok={false}>
              Falta: {DOCUMENT_LABELS[kind]}
            </Check>
          ))
        )}
      </ul>

      <dl className="grid gap-x-6 gap-y-2 rounded-lg bg-muted/50 p-4 sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">Tipo</dt>
        <dd className="font-medium">{TEACHER_TYPE_LABELS[application.type]}</dd>
        <dt className="text-muted-foreground">Facultad</dt>
        <dd className="font-medium">{facultyName}</dd>
        <dt className="text-muted-foreground">Carrera</dt>
        <dd className="font-medium">
          {application.careerName}
          {application.graduationYear ? ` (egreso ${application.graduationYear})` : ""}
        </dd>
        <dt className="text-muted-foreground">Presentación</dt>
        <dd className="whitespace-pre-line">{application.bio}</dd>
        <dt className="text-muted-foreground">Materias</dt>
        <dd>
          <ul className="flex flex-col gap-1">
            {application.subjects.map((s) => (
              <li key={s.subjectId}>
                <span className="font-medium">{subjectName(s.subjectId)}</span>
                <span className="text-muted-foreground">
                  {" · "}
                  {[
                    s.individualPriceCents !== null &&
                      `individual ${formatArs(s.individualPriceCents)}/h`,
                    s.groupPriceCents !== null &&
                      `grupal ${formatArs(s.groupPriceCents)}/h por alumno`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </dd>
      </dl>

      <p className="text-muted-foreground">
        Una persona del equipo revisa tu solicitud a mano. Mientras está en revisión no se puede
        modificar.
      </p>
    </div>
  );
}
