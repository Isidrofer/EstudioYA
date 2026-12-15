/**
 * Estado del formulario del asistente "Quiero ser profesor" y su validación.
 *
 * El usuario escribe los precios en pesos y el año como texto; acá se convierten a lo que espera
 * `teacherApplicationSchema` (centavos y números). Las reglas salen de `@estudioya/shared`
 * (`teacherApplicationSchema`, `isPriceInRange`, `PRICE_RANGE_CENTS`): no se duplican.
 */
import {
  PRICE_RANGE_CENTS,
  formatArs,
  isPriceInRange,
  teacherApplicationSchema,
  type TeacherApplicationDto,
  type TeacherApplicationInput,
  type TeacherType,
} from "@estudioya/shared";
import { isApiError } from "@/lib/api";

export interface SubjectOfferValues {
  subjectId: string;
  /** Precio en pesos, como lo escribe el usuario. Vacío = no ofrece ese tipo de clase. */
  individual: string;
  group: string;
}

export interface ApplicationValues {
  type: TeacherType | "";
  facultyId: string;
  careerName: string;
  graduationYear: string;
  bio: string;
  subjects: SubjectOfferValues[];
}

export const EMPTY_VALUES: ApplicationValues = {
  type: "",
  facultyId: "",
  careerName: "",
  graduationYear: "",
  bio: "",
  subjects: [],
};

/**
 * Errores por campo, con la ruta completa como clave: `careerName`, `subjects`,
 * `subjects.0.individualPriceCents`… (el mismo formato que `errors[].field` de la API).
 */
export type ErrorMap = Record<string, string>;

const centsToPesos = (cents: number | null) => (cents === null ? "" : String(cents / 100));

export function valuesFromDto(dto: TeacherApplicationDto): ApplicationValues {
  return {
    type: dto.type,
    facultyId: dto.facultyId ?? "",
    careerName: dto.careerName ?? "",
    graduationYear: dto.graduationYear === null ? "" : String(dto.graduationYear),
    bio: dto.bio ?? "",
    subjects: dto.subjects.map((s) => ({
      subjectId: s.subjectId,
      individual: centsToPesos(s.individualPriceCents),
      group: centsToPesos(s.groupPriceCents),
    })),
  };
}

/** "15.000" o "$ 15000" → 1500000 centavos. Vacío → `undefined`. Texto inválido → `NaN`. */
export function pesosToCents(text: string): number | undefined {
  const cleaned = text.replace(/[$\s.]/g, "");
  if (cleaned === "") return undefined;
  if (!/^\d+$/.test(cleaned)) return Number.NaN;
  return Number(cleaned) * 100;
}

/** Arma el cuerpo del `PUT /teacher-applications/me`. Se valida después con el schema. */
export function toInput(values: ApplicationValues): TeacherApplicationInput {
  const year = values.graduationYear.trim();
  return {
    type: values.type as TeacherType,
    facultyId: values.facultyId,
    careerName: values.careerName,
    // El año solo se manda para graduados.
    graduationYear: values.type === "GRADUATE" && year !== "" ? Number(year) : undefined,
    bio: values.bio,
    subjects: values.subjects.map((s) => ({
      subjectId: s.subjectId,
      individualPriceCents: pesosToCents(s.individual),
      groupPriceCents: pesosToCents(s.group),
    })),
  };
}

/* ── Validación por paso ────────────────────────────────────────────── */

export const DATA_FIELDS = ["type", "facultyId", "careerName", "graduationYear", "bio"] as const;

/** Mensajes en español para los errores genéricos de Zod que no tienen texto propio en el schema. */
const FRIENDLY_MESSAGES: Record<string, string> = {
  type: "Elegí cómo vas a dar clases.",
  facultyId: "Elegí tu facultad.",
  careerName: "Escribí el nombre de tu carrera (entre 2 y 120 caracteres).",
  graduationYear: "Indicá un año de egreso válido.",
  bio: "La presentación debe tener entre 30 y 1000 caracteres.",
};

function schemaErrors(values: ApplicationValues): ErrorMap {
  const parsed = teacherApplicationSchema.safeParse(toInput(values));
  const errors: ErrorMap = {};
  if (parsed.success) return errors;
  for (const issue of parsed.error.issues) {
    const key = issue.path.join(".");
    if (key in errors) continue;
    // Los mensajes que ya escribe el schema en español (refinamientos y el mínimo de la bio) se
    // respetan; los genéricos de Zod (en inglés) se reemplazan por uno propio del campo.
    const hasOwnMessage = issue.code === "custom" || (key === "bio" && issue.code === "too_small");
    const friendly = FRIENDLY_MESSAGES[String(issue.path[0])];
    errors[key] = !hasOwnMessage && friendly ? friendly : issue.message;
  }
  return errors;
}

/** Errores del paso 1 (tus datos). */
export function validateData(values: ApplicationValues): ErrorMap {
  const all = schemaErrors(values);
  const errors: ErrorMap = {};
  for (const field of DATA_FIELDS) if (all[field]) errors[field] = all[field];
  return errors;
}

/** Errores del paso 2 (materias y precios): schema + rango de precios (BR-03) + grupal < individual (BR-04). */
export function validateSubjects(values: ApplicationValues): ErrorMap {
  const errors: ErrorMap = {};
  if (values.subjects.length === 0) {
    errors.subjects = "Elegí al menos una materia.";
    return errors;
  }

  values.subjects.forEach((s, i) => {
    const individual = pesosToCents(s.individual);
    const group = pesosToCents(s.group);
    const indKey = `subjects.${i}.individualPriceCents`;
    const groupKey = `subjects.${i}.groupPriceCents`;

    if (individual === undefined && group === undefined) {
      errors[indKey] = "Indicá al menos un precio (individual o grupal).";
      return;
    }
    if (individual !== undefined) {
      const r = PRICE_RANGE_CENTS.INDIVIDUAL;
      if (Number.isNaN(individual)) errors[indKey] = "Escribí solo números, sin centavos.";
      else if (!isPriceInRange("INDIVIDUAL", individual))
        errors[indKey] = `Tiene que estar entre ${formatArs(r.min)} y ${formatArs(r.max)}.`;
    }
    if (group !== undefined) {
      const r = PRICE_RANGE_CENTS.GROUP;
      if (Number.isNaN(group)) errors[groupKey] = "Escribí solo números, sin centavos.";
      else if (!isPriceInRange("GROUP", group))
        errors[groupKey] = `Tiene que estar entre ${formatArs(r.min)} y ${formatArs(r.max)}.`;
      else if (individual !== undefined && !Number.isNaN(individual) && group >= individual)
        errors[groupKey] = "El precio grupal por alumno debe ser menor que el individual.";
    }
  });

  // Lo que el schema detecte y no esté cubierto arriba (ej. más de 30 materias, materia repetida).
  const all = schemaErrors(values);
  for (const [key, message] of Object.entries(all)) {
    if (key.startsWith("subjects") && !(key in errors) && !key.endsWith("PriceCents")) {
      errors[key] = message;
    }
  }
  return errors;
}

/* ── Errores de la API ──────────────────────────────────────────────── */

export interface ApiFormErrors {
  fields: ErrorMap;
  form?: string;
}

/** Traduce un error de la API a errores por campo (`errors[].field`) y un mensaje general. */
export function apiErrorToErrors(error: unknown): ApiFormErrors {
  if (!isApiError(error)) return { fields: {}, form: "Ocurrió un error inesperado. Probá de nuevo." };
  if (error.code === "NETWORK_ERROR") {
    return {
      fields: {},
      form: "No pudimos conectarnos con el servidor. Revisá tu conexión y probá de nuevo.",
    };
  }
  if (error.status >= 500) {
    return { fields: {}, form: "Tuvimos un problema en el servidor. Probá de nuevo en unos minutos." };
  }
  const fields: ErrorMap = {};
  for (const { field, message } of error.fieldErrors) {
    if (field && !(field in fields)) fields[field] = message;
  }
  const form = Object.keys(fields).length === 0 ? (error.detail ?? error.title) : undefined;
  return { fields, form };
}

/** Paso del asistente al que pertenece un campo con error (para volver a mostrarlo). */
export function stepOfField(field: string): number {
  if ((DATA_FIELDS as readonly string[]).includes(field)) return 0;
  if (field.startsWith("subjects")) return 1;
  if (field === "file" || field === "documents" || field === "kind") return 2;
  return -1;
}
