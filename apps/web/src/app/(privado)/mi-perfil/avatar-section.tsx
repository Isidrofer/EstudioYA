"use client";

/**
 * Foto de perfil (FE-21): subir o reemplazar (JPG o PNG, hasta 2 MB) y borrar. La API la valida por
 * contenido y le quita los metadatos (ubicación, etc.); acá solo se revisa tipo y tamaño antes de
 * subirla, para no esperar la subida para enterarse de que no sirve.
 */
import {
  ALLOWED_AVATAR_FORMATS_LABEL,
  MAX_AVATAR_BYTES,
  type TeacherOwnProfileDto,
} from "@estudioya/shared";
import { CameraIcon, Trash2Icon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { TeacherAvatar } from "@/components/teachers/teacher-avatar";
import { Button } from "@/components/ui/button";
import { useDeleteAvatar, useUploadAvatar } from "@/hooks/use-teacher-profile";
import { isApiError } from "@/lib/api";
import { Panel } from "../quiero-ser-profesor/fields";

const AVATAR_TYPES = ["image/jpeg", "image/png"];

function avatarFileError(file: File): string | null {
  if (!AVATAR_TYPES.includes(file.type)) {
    return `Formato no permitido. Subí un ${ALLOWED_AVATAR_FORMATS_LABEL}.`;
  }
  if (file.size > MAX_AVATAR_BYTES) return "La imagen supera los 2 MB.";
  return null;
}

const apiMessage = (error: unknown) =>
  isApiError(error)
    ? (error.fieldError("file") ?? error.detail ?? error.title)
    : "Ocurrió un error inesperado. Probá de nuevo.";

export function AvatarSection({
  profile,
  disabled,
}: {
  profile: TeacherOwnProfileDto;
  disabled: boolean;
}) {
  const upload = useUploadAvatar();
  const remove = useDeleteAvatar();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inputId = useId();
  const name = `${profile.firstName} ${profile.lastName}`;
  const busy = upload.isPending || remove.isPending;

  function choose(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    setMessage(null);
    const fileError = avatarFileError(file);
    setError(fileError);
    if (fileError) return;
    upload.mutate(file, {
      onSuccess: () => setMessage("Actualizamos tu foto."),
      onError: (e) => setError(apiMessage(e)),
    });
  }

  function deletePhoto() {
    setError(null);
    setMessage(null);
    remove.mutate(undefined, {
      onSuccess: () => {
        setConfirmDelete(false);
        setMessage("Borramos tu foto. En tu perfil se ven tus iniciales.");
      },
      onError: (e) => setError(apiMessage(e)),
    });
  }

  return (
    <Panel>
      <section aria-labelledby="foto" className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <TeacherAvatar key={profile.avatarUrl ?? "sin-foto"} name={name} url={profile.avatarUrl} size="xl" />
        <div className="min-w-0 flex-1 space-y-2">
          <h2 id="foto" className="font-semibold text-brand-navy">
            Foto de perfil
          </h2>
          <p id={`${inputId}-ayuda`} className="text-sm text-muted-foreground">
            {ALLOWED_AVATAR_FORMATS_LABEL}, hasta 2 MB. Una foto de tu cara, con buena luz, genera
            más confianza. Le quitamos los datos de ubicación al guardarla.
          </p>

          <div className="flex flex-wrap gap-2">
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept={AVATAR_TYPES.join(",")}
              className="sr-only"
              disabled={disabled || busy}
              aria-describedby={`${inputId}-ayuda`}
              onChange={(e) => choose(e.target.files?.[0])}
            />
            {/* El label hace de botón: abre el selector de archivos y se puede usar con teclado. */}
            <label
              htmlFor={inputId}
              tabIndex={disabled || busy ? -1 : 0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              aria-disabled={disabled || busy || undefined}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-sm font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-disabled:pointer-events-none aria-disabled:opacity-50"
            >
              <CameraIcon className="size-4" aria-hidden="true" />
              {upload.isPending
                ? "Subiendo…"
                : profile.avatarUrl
                  ? "Cambiar foto"
                  : "Subir foto"}
            </label>
            {profile.avatarUrl && !confirmDelete && (
              <Button
                variant="outline"
                onClick={() => setConfirmDelete(true)}
                disabled={disabled || busy}
                className="h-9 text-destructive hover:bg-red-50 hover:text-destructive"
              >
                <Trash2Icon aria-hidden="true" /> Borrar foto
              </Button>
            )}
          </div>

          {confirmDelete && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3 text-sm">
              <span>¿Borrar tu foto? En tu perfil se van a ver tus iniciales.</span>
              <Button variant="destructive" size="sm" onClick={deletePhoto} disabled={busy}>
                {remove.isPending ? "Borrando…" : "Sí, borrar"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmDelete(false)}
                disabled={busy}
              >
                Volver
              </Button>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="text-sm text-green-800">
              {message}
            </p>
          )}
        </div>
      </section>
    </Panel>
  );
}
