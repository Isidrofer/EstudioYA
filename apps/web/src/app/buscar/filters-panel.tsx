"use client";

import { useId } from "react";
import {
  CLASS_TYPES,
  MODALITY_FILTERS,
  type ClassType,
  type FacultyDto,
  type ModalityFilter,
  type SubjectDto,
} from "@estudioya/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CLASS_TYPE_LABEL, MODALITY_FILTER_LABEL } from "@/components/teachers/labels";
import { cn } from "@/lib/utils";
import type { SearchState } from "./search-state";

export const selectClass =
  "h-9 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

/** Grupo de botones excluyentes (radio) con el estilo "segmented" del mockup. */
function Segmented<T extends string>({
  legend,
  name,
  options,
  labels,
  value,
  onChange,
  hint,
}: {
  legend: string;
  hint?: string;
  name: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}) {
  const all = [undefined, ...options] as const;
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{legend}</legend>
      <div
        className={cn(
          "grid gap-1 rounded-lg bg-muted p-1 text-sm",
          all.length === 3 ? "grid-cols-3" : "grid-cols-2",
        )}
      >
        {all.map((option) => (
          <label
            key={option ?? "all"}
            className="cursor-pointer rounded-md px-2 py-1 text-center transition-colors has-checked:bg-white has-checked:font-semibold has-checked:text-brand-navy has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {option ? labels[option] : "Todas"}
          </label>
        ))}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </fieldset>
  );
}

export interface PriceDraft {
  min: string;
  max: string;
}

export interface FiltersPanelProps {
  state: SearchState;
  faculties: FacultyDto[] | undefined;
  facultiesLoading: boolean;
  subjects: SubjectDto[] | undefined;
  subjectsLoading: boolean;
  price: PriceDraft;
  priceError: string | null;
  activeCount: number;
  onFacultyChange: (facultyId: string | undefined) => void;
  onSubjectChange: (subjectId: string | undefined) => void;
  onClassTypeChange: (classType: ClassType | undefined) => void;
  onModalityChange: (modality: ModalityFilter | undefined) => void;
  onPriceChange: (price: PriceDraft) => void;
  onClear: () => void;
}

/** Filtros combinables de la búsqueda. Cada cambio se aplica solo (no hay botón "Aplicar"). */
export function FiltersPanel(props: FiltersPanelProps) {
  const {
    state,
    faculties,
    facultiesLoading,
    subjects,
    subjectsLoading,
    price,
    priceError,
    activeCount,
  } = props;
  const id = useId();
  const priceErrorId = `${id}-price-error`;

  const sortedSubjects = subjects
    ? [...subjects].sort((a, b) => a.name.localeCompare(b.name, "es"))
    : [];

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-faculty`}>Facultad</Label>
        <select
          id={`${id}-faculty`}
          className={selectClass}
          value={state.facultyId ?? ""}
          disabled={facultiesLoading && !faculties}
          onChange={(e) => props.onFacultyChange(e.target.value || undefined)}
        >
          <option value="">{facultiesLoading ? "Cargando…" : "Todas"}</option>
          {faculties?.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-subject`}>Materia</Label>
        <select
          id={`${id}-subject`}
          className={selectClass}
          value={state.subjectId ?? ""}
          disabled={subjectsLoading && !subjects}
          onChange={(e) => props.onSubjectChange(e.target.value || undefined)}
        >
          <option value="">{subjectsLoading ? "Cargando…" : "Todas"}</option>
          {sortedSubjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <Segmented
        legend="Tipo de clase"
        name={`${id}-class-type`}
        options={CLASS_TYPES}
        labels={CLASS_TYPE_LABEL}
        value={state.classType}
        onChange={props.onClassTypeChange}
      />

      <Segmented
        legend="Modalidad"
        name={`${id}-modality`}
        options={MODALITY_FILTERS}
        labels={MODALITY_FILTER_LABEL}
        value={state.modality}
        onChange={props.onModalityChange}
        hint="Según los horarios que publicó cada profe."
      />

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">Precio por hora (en pesos)</legend>
        <div className="flex items-center gap-2">
          <Input
            aria-label="Precio mínimo por hora, en pesos"
            placeholder="Mín."
            inputMode="numeric"
            autoComplete="off"
            maxLength={9}
            value={price.min}
            aria-invalid={priceError ? true : undefined}
            aria-describedby={priceError ? priceErrorId : undefined}
            onChange={(e) => props.onPriceChange({ ...price, min: e.target.value })}
            className="h-9 bg-white"
          />
          <span className="text-muted-foreground" aria-hidden="true">
            –
          </span>
          <Input
            aria-label="Precio máximo por hora, en pesos"
            placeholder="Máx."
            inputMode="numeric"
            autoComplete="off"
            maxLength={9}
            value={price.max}
            aria-invalid={priceError ? true : undefined}
            aria-describedby={priceError ? priceErrorId : undefined}
            onChange={(e) => props.onPriceChange({ ...price, max: e.target.value })}
            className="h-9 bg-white"
          />
        </div>
        {priceError ? (
          <p id={priceErrorId} role="alert" className="text-xs text-destructive">
            {priceError}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            En clases grupales, el precio es por alumno.
          </p>
        )}
      </fieldset>

      <Button
        type="button"
        variant="outline"
        className="h-9 w-full"
        onClick={props.onClear}
        disabled={activeCount === 0 && !state.q}
      >
        Limpiar filtros
      </Button>
    </div>
  );
}
