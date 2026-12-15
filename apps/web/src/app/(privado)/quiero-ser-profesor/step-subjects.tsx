"use client";

import { PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { PRICE_RANGE_CENTS, formatArs, type SubjectDto } from "@estudioya/shared";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { FieldMessage, describedBy } from "./fields";
import type { ApplicationValues, ErrorMap, SubjectOfferValues } from "./form-state";

/** Máximo de materias que acepta `teacherApplicationSchema`. */
const MAX_SUBJECTS = 30;
/** Cuántos resultados del buscador se muestran a la vez. */
const MAX_RESULTS = 8;

/** Minúsculas y sin tildes, para que "algebra" encuentre "Álgebra". */
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

interface StepSubjectsProps {
  values: ApplicationValues;
  errors: ErrorMap;
  subjects: SubjectDto[] | undefined;
  subjectsLoading: boolean;
  disabled: boolean;
  onChangeSubjects: (subjects: SubjectOfferValues[]) => void;
}

function PriceField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint: string;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
          $
        </span>
        <Input
          id={id}
          inputMode="numeric"
          placeholder="No ofrezco"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          disabled={disabled}
          className="h-10 bg-white pl-6"
        />
      </div>
      <FieldMessage id={id} error={error} hint={hint} />
    </div>
  );
}

const individualHint = `Entre ${formatArs(PRICE_RANGE_CENTS.INDIVIDUAL.min)} y ${formatArs(PRICE_RANGE_CENTS.INDIVIDUAL.max)}`;
const groupHint = `Entre ${formatArs(PRICE_RANGE_CENTS.GROUP.min)} y ${formatArs(PRICE_RANGE_CENTS.GROUP.max)}`;

/** Paso 2: materias que da y su precio por hora (individual y/o grupal por alumno). */
export default function StepSubjects({
  values,
  errors,
  subjects,
  subjectsLoading,
  disabled,
  onChangeSubjects,
}: StepSubjectsProps) {
  const [search, setSearch] = useState("");
  const [allFaculties, setAllFaculties] = useState(false);

  const byId = useMemo(() => new Map((subjects ?? []).map((s) => [s.id, s])), [subjects]);

  const results = useMemo(() => {
    const q = normalize(search);
    const selectedIds = new Set(values.subjects.map((s) => s.subjectId));
    return (subjects ?? [])
      .filter((s) => allFaculties || s.facultyId === values.facultyId)
      .filter((s) => !selectedIds.has(s.id))
      .filter((s) => q === "" || normalize(s.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [subjects, search, allFaculties, values.facultyId, values.subjects]);

  const full = values.subjects.length >= MAX_SUBJECTS;

  function update(index: number, patch: Partial<SubjectOfferValues>) {
    onChangeSubjects(values.subjects.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  function add(subjectId: string) {
    onChangeSubjects([...values.subjects, { subjectId, individual: "", group: "" }]);
    setSearch("");
  }

  function remove(index: number) {
    onChangeSubjects(values.subjects.filter((_, i) => i !== index));
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">
        Precios por hora, en pesos. Dejá vacío el tipo de clase que no ofrecés. En las grupales el
        precio es por alumno y tiene que ser menor que el individual.
      </p>

      {values.subjects.length > 0 && (
        <ul className="flex flex-col gap-3" aria-label="Materias elegidas">
          {values.subjects.map((offer, i) => {
            const subject = byId.get(offer.subjectId);
            const name = subject?.name ?? (subjectsLoading ? "Cargando…" : "Materia");
            const subjectError = errors[`subjects.${i}.subjectId`] ?? errors[`subjects.${i}`];
            return (
              <li key={offer.subjectId} className="rounded-lg border border-border bg-white p-4">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <span className="font-semibold">{name}</span>
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    disabled={disabled}
                    className="rounded p-1 text-muted-foreground hover:text-destructive disabled:opacity-50"
                    aria-label={`Quitar ${name}`}
                  >
                    <Trash2Icon className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {subjectError && <p className="mb-2 text-sm text-destructive">{subjectError}</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <PriceField
                    id={`subjects-${i}-individual`}
                    label="Individual (por hora)"
                    value={offer.individual}
                    onChange={(value) => update(i, { individual: value })}
                    error={errors[`subjects.${i}.individualPriceCents`]}
                    hint={individualHint}
                    disabled={disabled}
                  />
                  <PriceField
                    id={`subjects-${i}-group`}
                    label="Grupal (por hora, por alumno)"
                    value={offer.group}
                    onChange={(value) => update(i, { group: value })}
                    error={errors[`subjects.${i}.groupPriceCents`]}
                    hint={groupHint}
                    disabled={disabled}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="rounded-lg border-2 border-dashed border-border p-4">
        <Label htmlFor="subjects" className="mb-2">
          {values.subjects.length === 0 ? "Elegí las materias que das" : "Agregar otra materia"}
        </Label>
        <div className="relative">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="subjects"
            type="search"
            placeholder="Buscar materia…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            disabled={disabled || full}
            aria-invalid={errors.subjects ? true : undefined}
            aria-describedby={errors.subjects ? "subjects-error" : undefined}
            className="h-10 bg-white pl-8"
          />
        </div>
        {errors.subjects && (
          <p id="subjects-error" className="mt-1.5 text-sm text-destructive">
            {errors.subjects}
          </p>
        )}

        <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={allFaculties}
            onChange={(e) => setAllFaculties(e.target.checked)}
            disabled={disabled}
          />
          Mostrar materias de otras facultades
        </label>

        {full ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Llegaste al máximo de {MAX_SUBJECTS} materias.
          </p>
        ) : subjectsLoading ? (
          <p className="mt-3 text-sm text-muted-foreground" role="status">
            Cargando materias…
          </p>
        ) : results.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {search ? `No encontramos materias con “${search}”.` : "No hay más materias para agregar."}
          </p>
        ) : (
          <ul className="mt-3 flex flex-col divide-y divide-border rounded-lg border border-border bg-white">
            {results.slice(0, MAX_RESULTS).map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => add(s.id)}
                  disabled={disabled}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted",
                    "disabled:opacity-50",
                  )}
                >
                  <span>{s.name}</span>
                  <PlusIcon className="size-4 text-brand-orange-strong" aria-hidden="true" />
                  <span className="sr-only">Agregar</span>
                </button>
              </li>
            ))}
            {results.length > MAX_RESULTS && (
              <li className="px-3 py-2 text-xs text-muted-foreground">
                Y {results.length - MAX_RESULTS} más. Escribí para filtrar.
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
