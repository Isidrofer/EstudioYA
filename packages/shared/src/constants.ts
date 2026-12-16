/** Reglas de negocio compartidas entre API y web. Ver docs/ARCHITECTURE.md, sección 5. */

export const CURRENCY = 'ARS' as const;

/** Edad mínima para usar la plataforma. */
export const MIN_AGE = 18;

/**
 * Versión vigente de los términos y condiciones. Se guarda en cada usuario al registrarse.
 * BORRADOR hasta que un abogado revise los textos legales (ver ARCHITECTURE §12, D-06).
 */
export const CURRENT_TERMS_VERSION = '0.1-borrador';

/**
 * Las clases se pagan por transferencia directa al profesor, sin comisión (BR-01, ADR 0003).
 * Plazos confirmados en D-02 (PM-02, ADR 0003 §3.2). Cuando exista
 * `platform_settings`, los valores vigentes salen de `booking.paymentWindowMinutes` y
 * `booking.confirmWindowHours`; estas constantes quedan como valor por defecto.
 */

/** Minutos que tiene el alumno para transferir y avisar "Ya transferí" (BR-06). Retiene el cupo. */
export const BOOKING_PAYMENT_WINDOW_MINUTES = 10;

/** Horas que tiene el profesor para confirmar un pago informado (BR-12). */
export const BOOKING_CONFIRM_WINDOW_HOURS = 24;

export const ROLES = ['STUDENT', 'TEACHER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const CLASS_TYPES = ['INDIVIDUAL', 'GROUP'] as const;
export type ClassType = (typeof CLASS_TYPES)[number];

/** Modalidad de un horario (`availability_slots.modality`): virtual u online, o presencial. */
export const MODALITIES = ['ONLINE', 'IN_PERSON'] as const;
export type Modality = (typeof MODALITIES)[number];
