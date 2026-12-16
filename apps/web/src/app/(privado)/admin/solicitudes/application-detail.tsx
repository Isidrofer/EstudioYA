"use client";

/**
 * Detalle de una solicitud de profesor (FE-08): datos del aspirante, materias con precios,
 * documentos para descargar y, si está `PENDING`, aprobar (con confirmación) o rechazar con motivo.
 */
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  CheckIcon,
  DownloadIcon,
  FileTextIcon,
  Loader2Icon,
  XIcon,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  DOCUMENT_LABELS,
  formatArs,
  rejectApplicationSchema,
  type AdminApplicationDetailDto,
  type VerificationDocumentDto,
} from "@estudioya/shared";
import { TextareaField } from "@/app/(privado)/quiero-ser-profesor/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TEACHER_TYPE_LABEL } from "@/components/teachers/labels";
import {
  useAdminApplication,
  useApproveApplication,
  useDownloadDocument,
  useRejectApplication,
} from "@/hooks/use-admin-applications";
import { isApiError } from "@/lib/api";
import { formatDate } from "@/lib/dates";
import { apiErrorToFormErrors, issuesToFieldErrors } from "@/lib/form-errors";
import { STATUS_BADGE } from "./labels";

/** Largo máximo del motivo (el mismo que valida `rejectApplicationSchema`). */
const REASON_MAX = 500;

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Mensaje para un error de aprobar o rechazar. El `409` es que otro admin la revisó antes. */
function reviewErrorMessage(error: unknown): string {
  if (isApiError(error) && error.status === 409) {
    return "Esta solicitud ya no está pendiente: la revisó otro administrador. Actualizamos los datos.";
  }
  return apiErrorToFormErrors(error, []).form ?? "No pudimos completar la acción. Probá de nuevo.";
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-brand-navy">{title}</h3>
      {children}
    </div>
  );
}

function Documents({ application }: { application: AdminApplicationDetailDto }) {
  const download = useDownloadDocument(application.id);
  const pendingId = download.isPending ? download.variables?.id : undefined;

  return (
    <Section title="Documentos">
      {application.documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No subió documentos.</p>
      ) : (
        <ul className="space-y-2">
          {application.documents.map((doc: VerificationDocumentDto) => (
            <li key={doc.id}>
              <button
                type="button"
                onClick={() => download.mutate(doc)}
                disabled={pendingId === doc.id}
                className="flex w-full items-center gap-3 rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-60"
              >
                <FileTextIcon
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{DOCUMENT_LABELS[doc.kind]}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {doc.originalName} · {formatSize(doc.sizeBytes)} · {formatDate(doc.uploadedAt)}
                  </span>
                </span>
                {pendingId === doc.id ? (
                  <Loader2Icon
                    className="size-4 animate-spin text-muted-foreground"
                    aria-hidden="true"
                  />
                ) : (
                  <DownloadIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                )}
                <span className="sr-only">Descargar</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {download.isError && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {isApiError(download.error) && download.error.status === 404
            ? "El documento ya no existe (puede que el aspirante lo haya reemplazado)."
            : "No pudimos descargar el documento. Probá de nuevo."}
        </p>
      )}
      {application.missingDocuments.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-sm text-brand-orange-strong">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Falta: {application.missingDocuments.map((k) => DOCUMENT_LABELS[k]).join(", ")}.
        </p>
      )}
    </Section>
  );
}

/** Aprobar o rechazar. Cada acción pide un segundo paso para que no se haga por un clic sin querer. */
function ReviewActions({ application }: { application: AdminApplicationDetailDto }) {
  const approve = useApproveApplication(application.id);
  const reject = useRejectApplication(application.id);
  const [mode, setMode] = useState<"idle" | "approve" | "reject">("idle");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string>();
  const busy = approve.isPending || reject.isPending;
  const name = `${application.applicant.firstName} ${application.applicant.lastName}`;

  const submitReject = (e: FormEvent) => {
    e.preventDefault();
    const parsed = rejectApplicationSchema.safeParse({ reason });
    if (!parsed.success) {
      setReasonError(issuesToFieldErrors<"reason">(parsed.error.issues).reason);
      return;
    }
    setReasonError(undefined);
    reject.mutate(parsed.data.reason, {
      onError: (error) => {
        if (isApiError(error) && error.status !== 409) {
          setReasonError(apiErrorToFormErrors(error, ["reason"]).fields.reason);
        }
      },
    });
  };

  const error = approve.error ?? reject.error;

  return (
    <div className="space-y-3 border-t border-border pt-4">
      {error && !reasonError && (
        <p role="alert" className="text-sm text-destructive">
          {reviewErrorMessage(error)}
        </p>
      )}

      {mode === "idle" && (
        <div className="flex gap-2">
          <Button
            className="flex-1 bg-green-700 text-white hover:bg-green-700/90"
            onClick={() => setMode("approve")}
          >
            <CheckIcon aria-hidden="true" /> Aprobar
          </Button>
          <Button
            variant="outline"
            className="flex-1 border-destructive text-destructive hover:bg-destructive/10"
            onClick={() => setMode("reject")}
          >
            <XIcon aria-hidden="true" /> Rechazar
          </Button>
        </div>
      )}

      {mode === "approve" && (
        <div
          role="group"
          aria-label="Confirmar aprobación"
          className="space-y-3 rounded-lg bg-green-50 p-3"
        >
          <p className="text-sm">
            <strong>{name}</strong> pasa a ser profesor y aparece en las búsquedas. ¿Confirmás?
          </p>
          <div className="flex gap-2">
            <Button
              className="flex-1 bg-green-700 text-white hover:bg-green-700/90"
              disabled={busy}
              onClick={() => approve.mutate()}
            >
              {approve.isPending ? "Aprobando…" : "Sí, aprobar"}
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              disabled={busy}
              onClick={() => setMode("idle")}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {mode === "reject" && (
        <form onSubmit={submitReject} noValidate className="space-y-3">
          <TextareaField
            id="reject-reason"
            label="Motivo del rechazo"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={REASON_MAX}
            error={reasonError}
            hint={`Lo ve el aspirante: explicá qué tiene que corregir. Entre 10 y ${REASON_MAX} caracteres (${reason.trim().length}/${REASON_MAX}).`}
            autoFocus
            className="min-h-24"
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              variant="outline"
              className="flex-1 border-destructive text-destructive hover:bg-destructive/10"
              disabled={busy}
            >
              {reject.isPending ? "Rechazando…" : "Confirmar rechazo"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={busy}
              onClick={() => {
                setMode("idle");
                setReasonError(undefined);
              }}
            >
              Cancelar
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function ApplicationDetail({ applicationId }: { applicationId: string }) {
  const query = useAdminApplication(applicationId);

  if (query.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label="Cargando solicitud…"
        className="space-y-3 rounded-xl border border-border bg-white p-6"
      >
        <div className="h-6 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
        <div className="h-24 animate-pulse rounded bg-muted" />
        <div className="h-16 animate-pulse rounded bg-muted" />
      </div>
    );
  }

  if (query.isError) {
    const notFound =
      isApiError(query.error) && (query.error.status === 404 || query.error.status === 400);
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-xl border border-border bg-muted/40 p-8 text-center"
      >
        <p className="text-sm text-muted-foreground">
          {notFound ? "Esta solicitud no existe." : "No pudimos cargar la solicitud."}
        </p>
        {!notFound && (
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Reintentar
          </Button>
        )}
      </div>
    );
  }

  const a = query.data;
  const badge = STATUS_BADGE[a.status];

  return (
    <section
      aria-labelledby="application-title"
      className="space-y-5 rounded-xl border border-border bg-white p-6 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="application-title" className="text-lg font-semibold text-brand-navy">
            {a.applicant.firstName} {a.applicant.lastName}
          </h2>
          <p className="break-all text-sm text-muted-foreground">{a.applicant.email}</p>
        </div>
        <Badge tone={badge.tone} className="shrink-0">
          {badge.label}
        </Badge>
      </div>

      {a.status === "APPROVED" && (
        <p
          role="status"
          className="flex items-start gap-1.5 rounded-lg bg-green-50 p-3 text-sm text-green-800"
        >
          <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Aprobada: ya puede dar clases y aparece en las búsquedas.
        </p>
      )}
      {a.status === "REJECTED" && a.rejectionReason && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          <p className="font-medium">Motivo del rechazo</p>
          <p className="mt-1 whitespace-pre-line">{a.rejectionReason}</p>
        </div>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">Tipo</dt>
        <dd>{TEACHER_TYPE_LABEL[a.type]}</dd>
        <dt className="text-muted-foreground">Facultad</dt>
        <dd>{a.facultyName ?? "—"}</dd>
        <dt className="text-muted-foreground">Carrera</dt>
        <dd>{a.careerName ?? "—"}</dd>
        {a.type === "GRADUATE" && (
          <>
            <dt className="text-muted-foreground">Año de egreso</dt>
            <dd>{a.graduationYear ?? "—"}</dd>
          </>
        )}
        <dt className="text-muted-foreground">Actualizada</dt>
        <dd>{formatDate(a.updatedAt)}</dd>
      </dl>

      {a.bio && (
        <Section title="Presentación">
          <p className="text-sm leading-relaxed whitespace-pre-line">{a.bio}</p>
        </Section>
      )}

      <Section title="Materias y precios por hora">
        {a.subjects.length === 0 ? (
          <p className="text-sm text-muted-foreground">No cargó materias.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="pb-1 font-medium">
                  Materia
                </th>
                <th scope="col" className="pb-1 text-right font-medium">
                  Individual
                </th>
                <th scope="col" className="pb-1 text-right font-medium">
                  Grupal
                </th>
              </tr>
            </thead>
            <tbody>
              {a.subjects.map((s) => (
                <tr key={s.subjectId} className="border-t border-border">
                  <td className="py-1.5 pr-2">{a.subjectNames[s.subjectId] ?? "Materia"}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">
                    {s.individualPriceCents !== null ? formatArs(s.individualPriceCents) : "—"}
                  </td>
                  <td className="py-1.5 pl-2 text-right whitespace-nowrap">
                    {s.groupPriceCents !== null ? formatArs(s.groupPriceCents) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Documents application={a} />

      {a.status === "PENDING" && <ReviewActions application={a} />}
    </section>
  );
}
