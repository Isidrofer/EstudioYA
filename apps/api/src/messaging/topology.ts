/**
 * Topología de RabbitMQ (BE-05, docs/ARCHITECTURE.md §9). Todo durable: sobrevive reinicios del broker.
 *
 *   outbox ──► estudioya.events (topic) ──► <cola>                 ──► consumer
 *                                             │ falla (intento n ≤ 5)
 *                                             ▼
 *              estudioya.retry (topic) ──► estudioya.retry.<espera> (TTL) ─┐
 *                                                                          │ vence
 *              estudioya.requeue (topic) ◄──────────────────────────────────┘ ──► <cola>
 *                                             │ falla 5 veces más o mensaje inválido
 *                                             ▼
 *              estudioya.dlx (topic) ──► <cola>.dead  (revisión manual)
 *
 * Cada espera es una cola con su propio TTL, así un mensaje con espera corta nunca queda detrás de
 * uno con espera larga. Al vencer, RabbitMQ lo reenvía a `estudioya.requeue` con la misma routing
 * key (`<espera>.<cola>`), y cada cola escucha ahí `*.<cola>`: vuelve solo a la cola que falló.
 */

export const EXCHANGES = {
  events: 'estudioya.events',
  retry: 'estudioya.retry',
  requeue: 'estudioya.requeue',
  dlx: 'estudioya.dlx',
} as const;

/** Esperas entre reintentos: el intento n (1 a 5) espera `RETRY_DELAYS[n - 1]`. */
export const RETRY_DELAYS = [
  { label: '5s', ms: 5_000 },
  { label: '30s', ms: 30_000 },
  { label: '2m', ms: 2 * 60_000 },
  { label: '10m', ms: 10 * 60_000 },
  { label: '30m', ms: 30 * 60_000 },
] as const;
export const MAX_RETRIES = RETRY_DELAYS.length;

export const retryQueueName = (label: string) => `${EXCHANGES.retry}.${label}`;
export const deadQueueName = (queue: string) => `${queue}.dead`;
/** Routing key con la que un mensaje va a esperar su reintento y vuelve a su cola. */
export const retryRoutingKey = (label: string, queue: string) => `${label}.${queue}`;

export interface QueueDefinition {
  name: string;
  /** Eventos que recibe (routing keys del exchange `estudioya.events`). */
  routingKeys: readonly string[];
  /** Para qué sirve; queda en la documentación y en los logs. */
  purpose: string;
}

/**
 * Colas de la aplicación. Se declaran al conectar aunque todavía no tengan consumer: así los eventos
 * se van guardando y el consumer los procesa cuando llega (ej. los emails de BE-06).
 * Agregar una cola o una routing key acá es seguro; cambiarle los argumentos a una cola que ya
 * existe en el broker no (RabbitMQ responde PRECONDITION_FAILED): en ese caso, crear otra.
 */
export const QUEUES = {
  notificationsEmail: {
    name: 'notifications.email',
    routingKeys: [
      'teacher.approved',
      'teacher.rejected',
      'booking.created',
      'booking.payment_reported',
      'booking.confirmed',
      'booking.rejected',
      'booking.cancelled',
      'booking.expired',
      'booking.confirmation_reminder',
      'booking.refund_done',
      'booking.class_reminder',
      'support.ticket.created',
    ],
    purpose: 'Emails transaccionales (consumer en BE-06)',
  },
} as const satisfies Record<string, QueueDefinition>;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES]['name'];
export const ALL_QUEUES: readonly QueueDefinition[] = Object.values(QUEUES);

/** Argumentos de una cola de la aplicación: un rechazo sin reintento la manda a `<cola>.dead`. */
export const mainQueueArguments = (queue: string) => ({
  'x-dead-letter-exchange': EXCHANGES.dlx,
  'x-dead-letter-routing-key': queue,
});

/** Argumentos de una cola de espera: al vencer el TTL, el mensaje vuelve por `estudioya.requeue`. */
export const retryQueueArguments = (ms: number) => ({
  'x-message-ttl': ms,
  'x-dead-letter-exchange': EXCHANGES.requeue,
});
