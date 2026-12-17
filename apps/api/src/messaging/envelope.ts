import { z } from 'zod';

/**
 * Envoltorio común de todos los mensajes (docs/ARCHITECTURE.md §9). El `eventId` es el id de la fila
 * del outbox: si el publicador manda dos veces el mismo evento (al menos una vez), los consumers lo
 * reconocen. El payload lleva IDs, no copias de datos ni datos personales.
 */
export const EVENT_ENVELOPE_VERSION = 1;

export const eventEnvelopeSchema = z.object({
  eventId: z.string().uuid(),
  type: z.string().min(1),
  version: z.number().int().positive(),
  occurredAt: z.string().datetime(),
  payload: z.record(z.unknown()),
});
export type EventEnvelope = z.infer<typeof eventEnvelopeSchema>;

/** Una fila de `outbox_events` lista para publicar. */
export interface OutboxRow {
  id: string;
  routingKey: string;
  payload: unknown;
  createdAt: Date;
}

export function toEnvelope(row: OutboxRow): EventEnvelope {
  const payload =
    row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
      ? (row.payload as Record<string, unknown>)
      : { value: row.payload };
  return {
    eventId: row.id,
    type: row.routingKey,
    version: EVENT_ENVELOPE_VERSION,
    occurredAt: row.createdAt.toISOString(),
    payload,
  };
}

/** Lee un mensaje recibido. `null` si no es JSON o no cumple el contrato (va directo a `.dead`). */
export function parseEnvelope(content: Buffer): EventEnvelope | null {
  try {
    const parsed = eventEnvelopeSchema.safeParse(JSON.parse(content.toString('utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
