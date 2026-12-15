"use client";

import { CheckCircle2Icon, FileTextIcon, Loader2Icon, Trash2Icon, UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import {
  ALLOWED_DOCUMENT_FORMATS_LABEL,
  DOCUMENT_LABELS,
  MAX_DOCUMENT_BYTES,
  missingDocuments,
  type DocumentKind,
  type TeacherApplicationDto,
  type VerificationDocumentDto,
} from "@estudioya/shared";
import { Button } from "@/components/ui/button";
import { useDeleteTeacherDocument, useUploadTeacherDocument } from "@/hooks/use-teacher-application";
import { cn } from "@/lib/utils";
import { apiErrorToErrors } from "./form-state";

/** Tipos que acepta la API (la validación real la hace el servidor mirando el contenido). */
const ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/png"];
const MAX_MB = MAX_DOCUMENT_BYTES / (1024 * 1024);

export const formatBytes = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Documentos obligatorios según el tipo de profesor (los que faltarían sin nada subido). */
export const requiredDocuments = (application: TeacherApplicationDto): DocumentKind[] =>
  missingDocuments(application.type, []);

/** Revisión rápida en el navegador para no subir algo que la API va a rechazar. */
function checkFile(file: File): string | undefined {
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > MAX_DOCUMENT_BYTES) return `El archivo supera los ${MAX_MB} MB.`;
  if (file.type && !ALLOWED_MIME.includes(file.type)) {
    return `Formato no permitido. Subí un ${ALLOWED_DOCUMENT_FORMATS_LABEL}.`;
  }
  return undefined;
}

function DocumentRow({
  kind,
  document,
  required,
  disabled,
}: {
  kind: DocumentKind;
  document: VerificationDocumentDto | undefined;
  required: boolean;
  disabled: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const upload = useUploadTeacherDocument();
  const remove = useDeleteTeacherDocument();
  const busy = upload.isPending || remove.isPending;
  const errorId = `doc-${kind}-error`;

  function onFile(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = ""; // permite volver a elegir el mismo archivo
    if (!file) return;
    const problem = checkFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(undefined);
    upload.mutate(
      { kind, file },
      {
        onError: (err) => {
          const { fields, form } = apiErrorToErrors(err);
          setError(fields.file ?? fields.kind ?? Object.values(fields)[0] ?? form);
        },
      },
    );
  }

  function onRemove() {
    if (!document) return;
    setError(undefined);
    remove.mutate(document.id, {
      onError: (err) => setError(apiErrorToErrors(err).form ?? "No se pudo quitar el archivo."),
    });
  }

  return (
    <li className="rounded-lg border border-border bg-white p-3">
      <div className="flex flex-wrap items-center gap-3">
        {document ? (
          <CheckCircle2Icon className="size-6 shrink-0 text-green-700" aria-hidden="true" />
        ) : (
          <FileTextIcon className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <div className="min-w-40 flex-1">
          <p className="text-sm font-medium">{DOCUMENT_LABELS[kind]}</p>
          <p className="truncate text-xs text-muted-foreground">
            {document
              ? `${document.originalName} · ${formatBytes(document.sizeBytes)}`
              : required
                ? "Obligatorio · falta subir"
                : "Opcional"}
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <div className="ml-auto flex gap-2">
          {document && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRemove}
              disabled={disabled || busy}
              aria-label={`Quitar ${DOCUMENT_LABELS[kind]}`}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant={document ? "outline" : "default"}
            onClick={() => inputRef.current?.click()}
            disabled={disabled || busy}
            aria-describedby={error ? errorId : undefined}
            className={cn(!document && "bg-brand-navy text-white hover:bg-brand-navy/90")}
          >
            {upload.isPending ? (
              <Loader2Icon className="animate-spin" aria-hidden="true" />
            ) : (
              <UploadIcon aria-hidden="true" />
            )}
            {upload.isPending ? "Subiendo…" : document ? "Reemplazar" : "Subir"}
            <span className="sr-only"> {DOCUMENT_LABELS[kind]}</span>
          </Button>
        </div>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

/** Paso 3: subir los certificados que pide `missingDocuments()` según el tipo de profesor. */
export default function StepDocuments({
  application,
  error,
  disabled,
}: {
  application: TeacherApplicationDto;
  error?: string;
  disabled: boolean;
}) {
  const required = requiredDocuments(application);
  const byKind = new Map(application.documents.map((d) => [d.kind, d]));
  // Documentos de otro tipo de profesor (por ejemplo, si cambió de estudiante a graduado).
  const extra = application.documents.filter((d) => !required.includes(d.kind));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Formatos: {ALLOWED_DOCUMENT_FORMATS_LABEL}, hasta {MAX_MB} MB cada uno. Solo el equipo de
        EstudioYA puede verlos.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <ul className="flex flex-col gap-3" aria-label="Documentos obligatorios">
        {required.map((kind) => (
          <DocumentRow
            key={kind}
            kind={kind}
            document={byKind.get(kind)}
            required
            disabled={disabled}
          />
        ))}
      </ul>
      {extra.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Otros archivos subidos</p>
          <p className="text-xs text-muted-foreground">
            No hacen falta para el tipo de profesor que elegiste. Podés quitarlos.
          </p>
          <ul className="flex flex-col gap-3">
            {extra.map((doc) => (
              <DocumentRow
                key={doc.id}
                kind={doc.kind}
                document={doc}
                required={false}
                disabled={disabled}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
