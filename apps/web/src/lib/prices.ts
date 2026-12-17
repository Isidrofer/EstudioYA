/**
 * Precios escritos por el profesor en pesos ("15.000", "$ 15000") y su validación con las reglas de
 * la plataforma: rango por tipo de clase (BR-03, `isPriceInRange`) y grupal por alumno menor que el
 * individual (BR-04). Lo usan la solicitud (FE-07) y "Mi perfil de profesor" (FE-21); la API vuelve
 * a validar todo (`422 PRICE_OUT_OF_RANGE`).
 */
import { PRICE_RANGE_CENTS, formatArs, isPriceInRange } from "@estudioya/shared";

/** "15.000" → 1500000. Vacío → `undefined` (no ofrece). Texto que no es número → `NaN`. */
export function pesosToCents(text: string): number | undefined {
  const cleaned = text.replace(/[$\s.]/g, "");
  if (cleaned === "") return undefined;
  if (!/^\d+$/.test(cleaned)) return Number.NaN;
  return Number(cleaned) * 100;
}

/** 1500000 → "15000" para mostrar en un campo; `null` → "". */
export const centsToPesosText = (cents: number | null | undefined): string =>
  cents == null ? "" : String(Math.round(cents / 100));

export const INDIVIDUAL_PRICE_HINT = `Entre ${formatArs(PRICE_RANGE_CENTS.INDIVIDUAL.min)} y ${formatArs(PRICE_RANGE_CENTS.INDIVIDUAL.max)}`;
export const GROUP_PRICE_HINT = `Entre ${formatArs(PRICE_RANGE_CENTS.GROUP.min)} y ${formatArs(PRICE_RANGE_CENTS.GROUP.max)}`;

/** Errores de los dos precios de una materia, con los mismos textos en toda la web. */
export function offerPriceErrors(
  individualText: string,
  groupText: string,
): { individual?: string; group?: string } {
  const individual = pesosToCents(individualText);
  const group = pesosToCents(groupText);
  const errors: { individual?: string; group?: string } = {};

  if (individual === undefined && group === undefined) {
    errors.individual = "Indicá al menos un precio (individual o grupal).";
    return errors;
  }
  if (individual !== undefined) {
    const r = PRICE_RANGE_CENTS.INDIVIDUAL;
    if (Number.isNaN(individual)) errors.individual = "Escribí solo números, sin centavos.";
    else if (!isPriceInRange("INDIVIDUAL", individual))
      errors.individual = `Tiene que estar entre ${formatArs(r.min)} y ${formatArs(r.max)}.`;
  }
  if (group !== undefined) {
    const r = PRICE_RANGE_CENTS.GROUP;
    if (Number.isNaN(group)) errors.group = "Escribí solo números, sin centavos.";
    else if (!isPriceInRange("GROUP", group))
      errors.group = `Tiene que estar entre ${formatArs(r.min)} y ${formatArs(r.max)}.`;
    else if (individual !== undefined && !Number.isNaN(individual) && group >= individual)
      errors.group = "El precio grupal por alumno debe ser menor que el individual.";
  }
  return errors;
}
