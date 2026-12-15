import { formatArs, isPriceInRange, PRICE_RANGE_CENTS } from '@estudioya/shared';
import { ApiProblem } from '../../common/api-problem';

type FieldError = { field: string; message: string };

/**
 * Reglas de precio de una materia (BR-03 rango, BR-04 grupal menor que individual).
 * Las usan la solicitud de alta (`teacher-applications`) y la edición del perfil (`teachers/me`).
 * `prefix` arma el nombre del campo en los errores (ej. `subjects.0.`).
 */
export function validateOfferPrices(
  offer: { individualPriceCents?: number; groupPriceCents?: number },
  prefix = '',
): FieldError[] {
  const errors: FieldError[] = [];
  if (
    offer.individualPriceCents !== undefined &&
    !isPriceInRange('INDIVIDUAL', offer.individualPriceCents)
  ) {
    const r = PRICE_RANGE_CENTS.INDIVIDUAL;
    errors.push({
      field: `${prefix}individualPriceCents`,
      message: `Debe estar entre ${formatArs(r.min)} y ${formatArs(r.max)} por hora.`,
    });
  }
  if (offer.groupPriceCents !== undefined && !isPriceInRange('GROUP', offer.groupPriceCents)) {
    const r = PRICE_RANGE_CENTS.GROUP;
    errors.push({
      field: `${prefix}groupPriceCents`,
      message: `Debe estar entre ${formatArs(r.min)} y ${formatArs(r.max)} por hora, por alumno.`,
    });
  }
  // BR-04: el precio grupal por alumno debe ser menor que el individual.
  if (
    offer.individualPriceCents !== undefined &&
    offer.groupPriceCents !== undefined &&
    offer.groupPriceCents >= offer.individualPriceCents
  ) {
    errors.push({
      field: `${prefix}groupPriceCents`,
      message: 'El precio grupal por alumno debe ser menor que el individual.',
    });
  }
  return errors;
}

export const priceOutOfRange = (errors: FieldError[]) =>
  new ApiProblem(
    422,
    'PRICE_OUT_OF_RANGE',
    'Precio fuera del rango permitido',
    'Revisá los precios indicados.',
    errors,
  );
