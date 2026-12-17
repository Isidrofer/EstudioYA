"use client";

/**
 * "Sobre mí" (FE-21): la bio y "Acepto consultas posclase" (BR-22), con `PATCH /teachers/me`.
 * Solo se mandan los campos que cambiaron. Tipo de profesor, facultad, carrera y año de egreso se
 * verificaron con la documentación y no se editan acá (se cambian por soporte).
 */
import {
  teacherProfileUpdateSchema,
  type TeacherOwnProfileDto,
  type TeacherProfileUpdateInput,
} from "@estudioya/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useUpdateTeacherProfile } from "@/hooks/use-teacher-profile";
import { isApiError } from "@/lib/api";
import { Panel, TextareaField } from "../quiero-ser-profesor/fields";

const BIO_MAX = 1000;

export function AboutSection({
  profile,
  disabled,
}: {
  profile: TeacherOwnProfileDto;
  disabled: boolean;
}) {
  const update = useUpdateTeacherProfile();
  const [bio, setBio] = useState(profile.bio ?? "");
  const [accepts, setAccepts] = useState(profile.acceptsPostClassQuestions);
  const [bioError, setBioError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const changes: TeacherProfileUpdateInput = {};
  if (bio.trim() !== (profile.bio ?? "")) changes.bio = bio;
  if (accepts !== profile.acceptsPostClassQuestions) changes.acceptsPostClassQuestions = accepts;
  const unchanged = Object.keys(changes).length === 0;

  function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    const parsed = teacherProfileUpdateSchema.safeParse(changes);
    if (!parsed.success) {
      const issue = parsed.error.issues.find((i) => i.path[0] === "bio");
      setBioError(issue?.message ?? "Revisá el texto.");
      document.getElementById("bio")?.focus();
      return;
    }
    setBioError(null);
    update.mutate(parsed.data, {
      onSuccess: (p) => {
        setBio(p.bio ?? "");
        setAccepts(p.acceptsPostClassQuestions);
        setSaved(true);
      },
      onError: (error) => {
        if (isApiError(error)) setBioError(error.fieldError("bio") ?? null);
      },
    });
  }

  const formError =
    !bioError && update.error
      ? isApiError(update.error)
        ? (update.error.detail ?? update.error.title)
        : "Ocurrió un error inesperado. Probá de nuevo."
      : null;

  return (
    <Panel>
      <form onSubmit={submit} noValidate aria-labelledby="sobre-mi" className="space-y-4">
        <h2 id="sobre-mi" className="font-semibold text-brand-navy">
          Sobre mí
        </h2>
        <TextareaField
          id="bio"
          label="Tu presentación"
          value={bio}
          onChange={(e) => {
            setBio(e.target.value);
            setSaved(false);
          }}
          maxLength={BIO_MAX}
          disabled={disabled}
          error={bioError ?? undefined}
          hint={`Contá cómo das clase y en qué podés ayudar (mínimo 30 caracteres). ${bio.length}/${BIO_MAX}`}
        />

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={accepts}
            onChange={(e) => {
              setAccepts(e.target.checked);
              setSaved(false);
            }}
            disabled={disabled}
            aria-describedby="posclase-ayuda"
            className="mt-0.5 size-4 accent-brand-navy"
          />
          <span>
            <span className="font-medium">Acepto consultas posclase</span>
            <span id="posclase-ayuda" className="block text-muted-foreground">
              Después de la clase, tus alumnos pueden escribirte dudas cortas por el chat. En tu
              perfil se muestra como un beneficio.
            </span>
          </span>
        </label>

        {formError && (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            size="lg"
            disabled={disabled || unchanged || update.isPending}
            className="bg-brand-navy px-4 font-semibold text-white hover:bg-brand-navy/90"
          >
            {update.isPending ? "Guardando…" : "Guardar"}
          </Button>
          {saved && (
            <p role="status" className="text-sm text-green-800">
              Guardamos los cambios.
            </p>
          )}
        </div>
      </form>
    </Panel>
  );
}
