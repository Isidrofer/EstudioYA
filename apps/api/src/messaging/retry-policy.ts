import { MAX_RETRIES, RETRY_DELAYS } from './topology';

/** Header con la cantidad de reintentos que ya tuvo el mensaje (0 o ausente en la primera entrega). */
export const ATTEMPT_HEADER = 'x-estudioya-attempt';
/** Header con el último error, para revisar los mensajes de `<cola>.dead`. */
export const ERROR_HEADER = 'x-estudioya-error';
const MAX_ERROR_LENGTH = 500;

export type FailureDecision =
  | { action: 'retry'; attempt: number; delayLabel: string; delayMs: number }
  | { action: 'dead'; attempt: number };

/** Qué hacer con un mensaje cuyo consumer falló, según cuántos reintentos lleva. */
export function decideOnFailure(previousRetries: number): FailureDecision {
  const attempt = previousRetries + 1;
  if (attempt > MAX_RETRIES) return { action: 'dead', attempt: previousRetries };
  const delay = RETRY_DELAYS[attempt - 1];
  return { action: 'retry', attempt, delayLabel: delay.label, delayMs: delay.ms };
}

/** Reintentos que ya tuvo un mensaje, leídos de sus headers (valores raros cuentan como 0). */
export function retriesFromHeaders(headers: Record<string, unknown> | undefined): number {
  const raw = headers?.[ATTEMPT_HEADER];
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : 0;
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** Texto corto del error para el header (sin stack, que puede tener rutas o datos). */
export function errorSummary(error: unknown): string {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH - 1)}…` : text;
}
