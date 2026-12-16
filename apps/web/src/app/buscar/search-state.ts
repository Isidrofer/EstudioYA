/**
 * Estado de la búsqueda de profesores (FE-05) y su ida y vuelta con la URL.
 *
 * La URL es la fuente de verdad: se puede compartir la búsqueda, recargar y volver atrás sin
 * perderla. Los nombres coinciden con `teacherSearchSchema` salvo los precios, que en la URL van
 * en PESOS (más legibles: `?maxPrice=15000`) y se convierten a centavos para la API.
 *
 *   /buscar?q=&facultyId=&subjectId=&classType=&modality=&minPrice=&maxPrice=&sort=&page=
 *
 * Lo que no es válido en la URL (un id con otro formato, un valor desconocido) se ignora en vez
 * de mandarlo a la API y mostrar un error.
 */
import {
  CLASS_TYPES,
  MODALITY_FILTERS,
  TEACHER_SEARCH_Q_MAX,
  TEACHER_SORTS,
  teacherSearchSchema,
  type ClassType,
  type ModalityFilter,
  type TeacherSort,
} from "@estudioya/shared";
import type { TeacherSearchParams } from "@/hooks/use-teachers";

export interface SearchState {
  q: string;
  facultyId?: string;
  subjectId?: string;
  classType?: ClassType;
  modality?: ModalityFilter;
  /** En pesos enteros. */
  minPrice?: number;
  /** En pesos enteros. */
  maxPrice?: number;
  sort: TeacherSort;
  page: number;
}

/** Tope de los campos de precio, en pesos (7 cifras sobran para un precio por hora). */
export const MAX_PRICE_PESOS = 9_999_999;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const oneOf = <T extends string>(values: readonly T[], raw: string | null): T | undefined =>
  values.find((v) => v === raw);

const uuid = (raw: string | null) => (raw && UUID_RE.test(raw) ? raw : undefined);

/** Entero positivo desde un texto. Acepta "12.500" (separador de miles) y descarta el resto. */
export function parsePesos(raw: string | null | undefined): number | undefined {
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return undefined;
  const value = Number(digits);
  return Number.isSafeInteger(value) && value <= MAX_PRICE_PESOS ? value : undefined;
}

export function parseSearchState(params: URLSearchParams): SearchState {
  const page = Number(params.get("page"));
  return {
    q: (params.get("q") ?? "").trim().slice(0, TEACHER_SEARCH_Q_MAX),
    facultyId: uuid(params.get("facultyId")),
    subjectId: uuid(params.get("subjectId")),
    classType: oneOf(CLASS_TYPES, params.get("classType")),
    modality: oneOf(MODALITY_FILTERS, params.get("modality")),
    minPrice: parsePesos(params.get("minPrice")),
    maxPrice: parsePesos(params.get("maxPrice")),
    sort: oneOf(TEACHER_SORTS, params.get("sort")) ?? "recommended",
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

export function toQueryString(state: SearchState): string {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.facultyId) params.set("facultyId", state.facultyId);
  if (state.subjectId) params.set("subjectId", state.subjectId);
  if (state.classType) params.set("classType", state.classType);
  if (state.modality) params.set("modality", state.modality);
  if (state.minPrice !== undefined) params.set("minPrice", String(state.minPrice));
  if (state.maxPrice !== undefined) params.set("maxPrice", String(state.maxPrice));
  if (state.sort !== "recommended") params.set("sort", state.sort);
  if (state.page > 1) params.set("page", String(state.page));
  return params.toString();
}

/** `true` si el rango de precios es imposible (mínimo mayor que máximo). */
export const isPriceRangeInvalid = (min?: number, max?: number) =>
  min !== undefined && max !== undefined && min > max;

/**
 * Parámetros para `GET /teachers`. Se validan con el mismo schema que usa la API: si algo no
 * pasara (ej. rango de precios invertido escrito a mano en la URL), se descarta el precio.
 */
export function toApiParams(state: SearchState): TeacherSearchParams {
  const priceOk = !isPriceRangeInvalid(state.minPrice, state.maxPrice);
  const params: TeacherSearchParams = {
    q: state.q || undefined,
    facultyId: state.facultyId,
    subjectId: state.subjectId,
    classType: state.classType,
    modality: state.modality,
    minPrice: priceOk && state.minPrice !== undefined ? state.minPrice * 100 : undefined,
    maxPrice: priceOk && state.maxPrice !== undefined ? state.maxPrice * 100 : undefined,
    sort: state.sort,
    page: state.page,
  };
  // Sin claves `undefined`: la clave de la cache de TanStack Query queda estable.
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined),
  ) as TeacherSearchParams;
  return teacherSearchSchema.safeParse(clean).success ? clean : { sort: state.sort, page: 1 };
}

/** Cantidad de filtros activos (el texto libre, el orden y la página no cuentan). */
export function countActiveFilters(state: SearchState): number {
  return [
    state.facultyId,
    state.subjectId,
    state.classType,
    state.modality,
    state.minPrice !== undefined || state.maxPrice !== undefined ? true : undefined,
  ].filter(Boolean).length;
}
