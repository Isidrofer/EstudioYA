"use client";

import { CheckIcon, Loader2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { TeacherApplicationDto } from "@estudioya/shared";
import { FormAlert } from "@/components/auth/form-fields";
import { Button } from "@/components/ui/button";
import { useCatalogSubjects, useFaculties } from "@/hooks/use-catalog";
import {
  useSaveTeacherApplication,
  useSubmitTeacherApplication,
} from "@/hooks/use-teacher-application";
import { isApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Panel } from "./fields";
import {
  EMPTY_VALUES,
  apiErrorToErrors,
  stepOfField,
  toInput,
  validateData,
  validateSubjects,
  valuesFromDto,
  type ApplicationValues,
  type ErrorMap,
} from "./form-state";
import StepData from "./step-data";
import StepDocuments from "./step-documents";
import StepReview from "./step-review";
import StepSubjects from "./step-subjects";

const STEPS = ["Tus datos", "Materias y precios", "Documentación", "Revisar y enviar"] as const;

/** Id del elemento a enfocar para un campo con error (las materias usan ids con guiones). */
function elementIdFor(field: string): string {
  const match = /^subjects\.(\d+)\.(individual|group)PriceCents$/.exec(field);
  if (match) return `subjects-${match[1]}-${match[2]}`;
  if (field.startsWith("subjects")) return "subjects";
  return field;
}

/** Paso en el que conviene arrancar según lo que ya está guardado. */
function initialStep(application: TeacherApplicationDto | null): number {
  if (!application || application.status === "REJECTED") return 0;
  return application.missingDocuments.length > 0 ? 2 : 3;
}

function Stepper({
  current,
  maxReachable,
  onSelect,
}: {
  current: number;
  maxReachable: number;
  onSelect: (step: number) => void;
}) {
  return (
    <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Pasos de la solicitud">
      {STEPS.map((label, i) => {
        const reachable = i <= maxReachable;
        return (
          <li key={label}>
            <button
              type="button"
              onClick={() => onSelect(i)}
              disabled={!reachable || i === current}
              aria-current={i === current ? "step" : undefined}
              className="flex w-full flex-col items-center gap-1 rounded-lg text-center text-xs disabled:cursor-default"
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full border-2 font-bold",
                  i < current && "border-brand-navy bg-brand-navy text-white",
                  i === current && "border-brand-orange text-brand-orange-strong",
                  i > current && "border-border text-muted-foreground",
                )}
              >
                {i < current ? <CheckIcon className="size-4" aria-hidden="true" /> : i + 1}
              </span>
              <span
                className={cn(
                  "hidden sm:block",
                  i === current ? "font-semibold" : "text-muted-foreground",
                )}
              >
                {label}
              </span>
              <span className="sr-only sm:hidden">{label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Asistente de 4 pasos para pedir ser profesor (FE-07).
 *  1-2. Los datos y las materias se guardan juntos con `PUT /teacher-applications/me` al pasar al paso 3
 *       (la API exige la solicitud completa, con al menos una materia).
 *  3.   Los certificados se suben de a uno (`POST /teacher-applications/me/documents`).
 *  4.   Se revisa y se envía (`POST /teacher-applications/me/submit`).
 */
export default function TeacherWizard({ application }: { application: TeacherApplicationDto | null }) {
  const [values, setValues] = useState<ApplicationValues>(() =>
    application ? valuesFromDto(application) : EMPTY_VALUES,
  );
  const [step, setStep] = useState(() => initialStep(application));
  const [errors, setErrors] = useState<ErrorMap>({});
  const [formError, setFormError] = useState<string>();
  const [focusField, setFocusField] = useState<string>();
  const [savedNotice, setSavedNotice] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const faculties = useFaculties();
  const subjects = useCatalogSubjects();
  const save = useSaveTeacherApplication();
  const submit = useSubmitTeacherApplication();
  const busy = save.isPending || submit.isPending;

  // Cambios en los pasos 1-2 que todavía no se guardaron: obligan a pasar por "Siguiente" del paso 2.
  const dirty =
    !application || JSON.stringify(toInput(values)) !== JSON.stringify(toInput(valuesFromDto(application)));
  const maxReachable = dirty ? Math.min(step, 1) : 3;

  // Al cambiar de paso, el foco va al título del paso (lectores de pantalla y teclado).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    titleRef.current?.focus();
  }, [step]);

  // Enfoca el primer campo con error cuando el formulario deja de estar ocupado.
  useEffect(() => {
    if (!focusField || busy) return;
    document.getElementById(elementIdFor(focusField))?.focus();
    setFocusField(undefined);
  }, [focusField, busy, step]);

  function showErrors(next: ErrorMap, form?: string) {
    setErrors(next);
    setFormError(form);
    const first = Object.keys(next)[0];
    if (first) {
      const target = stepOfField(first);
      if (target >= 0 && target !== step) setStep(target);
      setFocusField(first);
    }
  }

  function setField<K extends keyof ApplicationValues>(field: K, value: ApplicationValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setSavedNotice(false);
  }

  function setSubjects(subjectsValue: ApplicationValues["subjects"]) {
    setValues((prev) => ({ ...prev, subjects: subjectsValue }));
    // Los índices cambian al quitar una materia: se limpian todos los errores de materias.
    setErrors((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([key]) => !key.startsWith("subjects"))),
    );
    setSavedNotice(false);
  }

  /** Valida los pasos 1 y 2 y los guarda; `onSaved` corre solo si la API respondió bien. */
  function saveData(onSaved: () => void) {
    const dataErrors = validateData(values);
    const subjectErrors = validateSubjects(values);
    const all = { ...dataErrors, ...subjectErrors };
    if (Object.keys(all).length > 0) {
      showErrors(all);
      return;
    }
    setErrors({});
    setFormError(undefined);
    save.mutate(toInput(values), {
      onSuccess: (saved) => {
        setValues(valuesFromDto(saved));
        onSaved();
      },
      onError: (error) => {
        const { fields, form } = apiErrorToErrors(error);
        showErrors(fields, form);
      },
    });
  }

  function next() {
    setFormError(undefined);
    if (step === 0) {
      const dataErrors = validateData(values);
      if (Object.keys(dataErrors).length > 0) return showErrors(dataErrors);
      setErrors({});
      setStep(1);
    } else if (step === 1) {
      saveData(() => setStep(2));
    } else if (step === 2) {
      if (application && application.missingDocuments.length > 0) {
        setFormError("Subí los documentos obligatorios para continuar.");
        return;
      }
      setStep(3);
    }
  }

  function send() {
    setFormError(undefined);
    submit.mutate(undefined, {
      onError: (error) => {
        // 422 por documentación incompleta: se vuelve al paso de documentos con el detalle.
        const missing = isApiError(error)
          ? error.fieldErrors.filter((e) => e.field === "documents").map((e) => e.message)
          : [];
        if (missing.length > 0) {
          setStep(2);
          setFormError(missing.join(" · "));
          return;
        }
        const { fields, form } = apiErrorToErrors(error);
        setFormError(form ?? Object.values(fields)[0]);
      },
    });
  }

  function back() {
    setFormError(undefined);
    setStep((s) => Math.max(0, s - 1));
  }

  return (
    <Panel>
      <Stepper current={step} maxReachable={maxReachable} onSelect={(s) => setStep(s)} />

      <h2
        ref={titleRef}
        tabIndex={-1}
        className="mb-4 text-lg font-semibold text-brand-navy outline-none"
      >
        Paso {step + 1}: {STEPS[step]}
      </h2>

      {formError && step < 2 && (
        <div className="mb-4">
          <FormAlert>{formError}</FormAlert>
        </div>
      )}

      {step === 0 && (
        <StepData
          values={values}
          errors={errors}
          faculties={faculties.data}
          facultiesLoading={faculties.isPending}
          disabled={busy}
          onChange={setField}
        />
      )}
      {step === 1 && (
        <StepSubjects
          values={values}
          errors={errors}
          subjects={subjects.data}
          subjectsLoading={subjects.isPending}
          disabled={busy}
          onChangeSubjects={setSubjects}
        />
      )}
      {step === 2 && application && (
        <StepDocuments
          application={application}
          // El aviso de "faltan documentos" se oculta solo cuando ya están todos.
          error={application.missingDocuments.length > 0 ? formError : undefined}
          disabled={busy}
        />
      )}
      {step === 3 && application && (
        <StepReview
          application={application}
          faculties={faculties.data}
          subjects={subjects.data}
          error={formError}
        />
      )}

      {(faculties.isError || subjects.isError) && step < 2 && (
        <p className="mt-4 text-sm text-destructive" role="alert">
          No pudimos cargar las facultades o materias.{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              void faculties.refetch();
              void subjects.refetch();
            }}
          >
            Reintentar
          </button>
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" size="lg" onClick={back} disabled={step === 0 || busy}>
          Atrás
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {savedNotice && (
            <span className="text-sm text-green-700" role="status">
              Borrador guardado
            </span>
          )}
          {step === 1 && (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              disabled={busy}
              onClick={() => saveData(() => setSavedNotice(true))}
            >
              Guardar borrador
            </Button>
          )}
          {step < 3 ? (
            <Button
              type="button"
              size="lg"
              onClick={next}
              disabled={busy}
              className="bg-brand-orange-strong font-semibold text-white hover:opacity-90"
            >
              {save.isPending && <Loader2Icon className="animate-spin" aria-hidden="true" />}
              {save.isPending ? "Guardando…" : "Siguiente"}
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              onClick={send}
              disabled={busy || !application || application.missingDocuments.length > 0}
              className="bg-brand-orange-strong font-semibold text-white hover:opacity-90"
            >
              {submit.isPending && <Loader2Icon className="animate-spin" aria-hidden="true" />}
              {submit.isPending ? "Enviando…" : "Enviar a revisión"}
            </Button>
          )}
        </div>
      </div>
    </Panel>
  );
}
