"use client";

import type { FacultyDto, TeacherType } from "@estudioya/shared";
import { TextField } from "@/components/auth/form-fields";
import { cn } from "@/lib/utils";
import { SelectField, TextareaField } from "./fields";
import type { ApplicationValues, ErrorMap } from "./form-state";

const TYPE_OPTIONS: { value: TeacherType; title: string; hint: string }[] = [
  { value: "ADVANCED_STUDENT", title: "Soy estudiante avanzado", hint: "Todavía curso la carrera" },
  { value: "GRADUATE", title: "Soy graduado", hint: "Ya tengo el título" },
];

const BIO_MAX = 1000;

interface StepDataProps {
  values: ApplicationValues;
  errors: ErrorMap;
  faculties: FacultyDto[] | undefined;
  facultiesLoading: boolean;
  disabled: boolean;
  onChange: <K extends keyof ApplicationValues>(field: K, value: ApplicationValues[K]) => void;
}

/** Paso 1: tipo de profesor, facultad, carrera, año de egreso (graduados) y presentación. */
export default function StepData({
  values,
  errors,
  faculties,
  facultiesLoading,
  disabled,
  onChange,
}: StepDataProps) {
  return (
    <div className="flex flex-col gap-5">
      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={errors.type ? "type-error" : undefined}
      >
        <legend className="mb-2 text-sm font-medium">¿Cómo vas a dar clases?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {TYPE_OPTIONS.map((option, index) => (
            <label
              key={option.value}
              className={cn(
                "cursor-pointer rounded-lg border-2 border-border bg-white p-3 transition-colors has-checked:border-brand-orange has-checked:bg-accent/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                errors.type && "border-destructive/60",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                // El primero lleva el id del campo para poder enfocarlo si hay error.
                id={index === 0 ? "type" : undefined}
                type="radio"
                name="type"
                value={option.value}
                className="sr-only"
                checked={values.type === option.value}
                onChange={() => onChange("type", option.value)}
                disabled={disabled}
              />
              <span className="block font-semibold">{option.title}</span>
              <span className="text-xs text-muted-foreground">{option.hint}</span>
            </label>
          ))}
        </div>
        {errors.type && (
          <p id="type-error" className="text-sm text-destructive">
            {errors.type}
          </p>
        )}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="facultyId"
          label="Facultad"
          value={values.facultyId}
          onChange={(e) => onChange("facultyId", e.target.value)}
          error={errors.facultyId}
          disabled={disabled || facultiesLoading}
        >
          <option value="">{facultiesLoading ? "Cargando facultades…" : "Elegí tu facultad"}</option>
          {faculties?.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </SelectField>
        <TextField
          id="careerName"
          label="Carrera"
          placeholder="Ej: Ingeniería Civil"
          value={values.careerName}
          onChange={(e) => onChange("careerName", e.target.value)}
          error={errors.careerName}
          disabled={disabled}
          maxLength={120}
        />
      </div>

      {values.type === "GRADUATE" && (
        <div className="sm:max-w-[calc(50%-0.5rem)]">
          <TextField
            id="graduationYear"
            label="Año de egreso"
            inputMode="numeric"
            placeholder="Ej: 2024"
            value={values.graduationYear}
            onChange={(e) => onChange("graduationYear", e.target.value.replace(/\D/g, "").slice(0, 4))}
            error={errors.graduationYear}
            disabled={disabled}
          />
        </div>
      )}

      <TextareaField
        id="bio"
        label="Presentación"
        placeholder="Contá cómo das clases, qué experiencia tenés y qué se lleva el alumno."
        value={values.bio}
        onChange={(e) => onChange("bio", e.target.value)}
        error={errors.bio}
        hint={`Es lo primero que leen los alumnos en tu perfil. ${values.bio.trim().length}/${BIO_MAX} caracteres (mínimo 30).`}
        maxLength={BIO_MAX}
        disabled={disabled}
      />
    </div>
  );
}
