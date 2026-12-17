import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  connect,
  type Channel,
  type ChannelModel,
  type ConfirmChannel,
  type ConsumeMessage,
  type RecoveringChannelModel,
} from 'amqplib';
import { PrismaService } from '../prisma/prisma.service';
import { parseEnvelope, type EventEnvelope } from './envelope';
import {
  ATTEMPT_HEADER,
  ERROR_HEADER,
  decideOnFailure,
  errorSummary,
  retriesFromHeaders,
} from './retry-policy';
import {
  ALL_QUEUES,
  EXCHANGES,
  RETRY_DELAYS,
  deadQueueName,
  mainQueueArguments,
  retryQueueArguments,
  retryQueueName,
  retryRoutingKey,
  type QueueName,
} from './topology';

/**
 * Mensajes que el broker le adelanta a cada consumer. Se procesan de a uno y en el orden en que
 * llegan (ej. el email de "clase cancelada" antes que el de "te devolvieron la plata").
 */
const CONSUMER_PREFETCH = 10;

export type MessagingStatus = 'disabled' | 'connecting' | 'connected' | 'disconnected';
export type EventHandler = (event: EventEnvelope) => Promise<void>;

interface Consumer {
  queue: QueueName;
  handler: EventHandler;
}

/**
 * Conexión con RabbitMQ (BE-05). Usa la reconexión automática de amqplib: después de cada (re)conexión
 * corre `setup`, que vuelve a declarar la topología, abre el canal de publicación (con confirmaciones)
 * y vuelve a suscribir a los consumers registrados. Si el broker no está, la API arranca igual: los
 * eventos esperan en el outbox hasta que vuelva.
 *
 * Se apaga con `MESSAGING_ENABLED=false` o si falta `RABBITMQ_URL` (por ejemplo, en tests).
 *
 * Consumers: `consume(cola, handler)`. Los mensajes de una cola se procesan de a uno, en el orden en
 * que llegan. Cada evento se procesa una sola vez por cola aunque llegue
 * repetido (tabla `processed_events`); si el handler falla, se reintenta hasta 5 veces con espera
 * creciente y después queda en `<cola>.dead` con el último error en un header. Igual, los handlers
 * tienen que ser idempotentes: si falla justo después de hacer su trabajo, el evento se reintenta.
 */
@Injectable()
export class RabbitMqService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RabbitMqService.name);
  private connection: RecoveringChannelModel | undefined;
  private publishChannel: ConfirmChannel | undefined;
  private readonly consumers: Consumer[] = [];
  private state: MessagingStatus = 'disabled';

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  get status(): MessagingStatus {
    return this.state;
  }

  get isReady(): boolean {
    return this.state === 'connected' && this.publishChannel !== undefined;
  }

  get enabled(): boolean {
    return this.config.get<string>('MESSAGING_ENABLED') !== 'false' && !!this.url;
  }

  private get url(): string | undefined {
    return this.config.get<string>('RABBITMQ_URL') || undefined;
  }

  /**
   * Registra un consumer. Llamarlo en el constructor u `onModuleInit` del módulo que consume, antes
   * de que arranque la conexión; si se registra después, se suscribe en la próxima reconexión.
   */
  consume(queue: QueueName, handler: EventHandler): void {
    if (this.consumers.some((c) => c.queue === queue)) {
      throw new Error(`Ya hay un consumer para la cola ${queue}`);
    }
    this.consumers.push({ queue, handler });
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.enabled) {
      this.logger.warn(
        'Mensajería apagada (MESSAGING_ENABLED=false o sin RABBITMQ_URL): los eventos quedan en el outbox',
      );
      return;
    }
    this.state = 'connecting';
    const connection = await connect(this.url as string, {
      recovery: {
        waitForConnect: false,
        initialDelay: 500,
        maxDelay: 30_000,
        maxRetries: Infinity,
        setup: (model: ChannelModel) => this.setup(model),
      },
    });
    this.connection = connection;
    connection.on('connect', () => {
      this.state = 'connected';
      this.logger.log('Conectado a RabbitMQ');
    });
    connection.on('disconnect', (err: Error) => {
      this.state = 'disconnected';
      this.publishChannel = undefined;
      this.logger.warn(`Se cortó la conexión con RabbitMQ: ${err.message}`);
    });
    connection.on('connect-failed', (err: Error) => {
      this.state = 'disconnected';
      this.logger.warn(`No se pudo conectar a RabbitMQ: ${err.message}`);
    });
    // Sin listener de `error`, Node cierra el proceso aunque amqplib iba a reconectar.
    connection.on('error', (err: Error) => this.logger.warn(`Error de RabbitMQ: ${err.message}`));
    connection.on('handler-error', (err: Error, eventName: string) =>
      this.logger.error(`Error en un listener de RabbitMQ (${eventName})`, err),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    const connection = this.connection;
    this.connection = undefined;
    this.publishChannel = undefined;
    if (!connection) return;
    try {
      await connection.close();
    } catch {
      // Ya estaba cerrada.
    }
  }

  /**
   * Publica un evento en `estudioya.events` y espera la confirmación del broker. Persistente.
   * Rechaza si no hay conexión o el broker no lo confirma: el publicador del outbox lo reintenta.
   */
  async publish(event: EventEnvelope): Promise<void> {
    const channel = this.publishChannel;
    if (!channel || this.state !== 'connected') throw new Error('RabbitMQ no está conectado');
    await new Promise<void>((resolve, reject) => {
      channel.publish(
        EXCHANGES.events,
        event.type,
        Buffer.from(JSON.stringify(event)),
        {
          persistent: true,
          contentType: 'application/json',
          messageId: event.eventId,
          type: event.type,
          timestamp: Math.floor(Date.parse(event.occurredAt) / 1000),
        },
        (err: unknown) =>
          err ? reject(err instanceof Error ? err : new Error(String(err))) : resolve(),
      );
    });
  }

  // ───────────── Conexión ─────────────

  private async setup(model: ChannelModel): Promise<void> {
    const channel = await model.createConfirmChannel();
    channel.on('error', (err: Error) => this.logger.warn(`Canal de publicación: ${err.message}`));
    channel.on('close', () => {
      if (this.publishChannel === channel) this.publishChannel = undefined;
    });
    await this.declareTopology(channel);
    this.publishChannel = channel;
    for (const consumer of this.consumers) await this.startConsumer(model, consumer);
  }

  /** Declara exchanges y colas. Idempotente: si ya existen con los mismos argumentos, no hace nada. */
  private async declareTopology(ch: Channel): Promise<void> {
    for (const name of Object.values(EXCHANGES)) {
      await ch.assertExchange(name, 'topic', { durable: true });
    }
    for (const delay of RETRY_DELAYS) {
      const queue = retryQueueName(delay.label);
      await ch.assertQueue(queue, { durable: true, arguments: retryQueueArguments(delay.ms) });
      await ch.bindQueue(queue, EXCHANGES.retry, `${delay.label}.#`);
    }
    for (const q of ALL_QUEUES) {
      await ch.assertQueue(q.name, { durable: true, arguments: mainQueueArguments(q.name) });
      for (const key of q.routingKeys) await ch.bindQueue(q.name, EXCHANGES.events, key);
      // Vuelve de cualquier espera: `<espera>.<cola>`.
      await ch.bindQueue(q.name, EXCHANGES.requeue, `*.${q.name}`);
      await ch.assertQueue(deadQueueName(q.name), { durable: true });
      await ch.bindQueue(deadQueueName(q.name), EXCHANGES.dlx, q.name);
    }
  }

  // ───────────── Consumers ─────────────

  private async startConsumer(model: ChannelModel, consumer: Consumer): Promise<void> {
    // Canal propio: si un consumer rompe su canal, no se lleva puesto el de publicación.
    const channel = await model.createConfirmChannel();
    channel.on('error', (err: Error) =>
      this.logger.warn(`Canal del consumer ${consumer.queue}: ${err.message}`),
    );
    await channel.prefetch(CONSUMER_PREFETCH);
    // Cadena de promesas: cada mensaje empieza cuando terminó el anterior.
    let queue: Promise<void> = Promise.resolve();
    await channel.consume(consumer.queue, (msg) => {
      if (!msg) return;
      queue = queue
        .then(() => this.handleDelivery(channel, consumer, msg))
        // Si falla algo fuera del handler (ej. el canal se cerró), la cadena sigue con el próximo.
        .catch((error: unknown) =>
          this.logger.error(`${consumer.queue}: error procesando un mensaje`, error as Error),
        );
    });
    this.logger.log(`Consumiendo ${consumer.queue}`);
  }

  private async handleDelivery(
    channel: ConfirmChannel,
    consumer: Consumer,
    msg: ConsumeMessage,
  ): Promise<void> {
    const event = parseEnvelope(msg.content);
    if (!event) {
      // No cumple el contrato: reintentar no sirve. El rechazo lo manda a `<cola>.dead`.
      this.logger.error(
        `Mensaje inválido en ${consumer.queue}; va a ${deadQueueName(consumer.queue)}`,
      );
      channel.nack(msg, false, false);
      return;
    }
    try {
      if (await this.alreadyProcessed(consumer.queue, event.eventId)) {
        channel.ack(msg);
        return;
      }
      await consumer.handler(event);
      await this.markProcessed(consumer.queue, event.eventId);
      channel.ack(msg);
    } catch (error) {
      await this.handleFailure(channel, consumer, msg, event, error);
    }
  }

  private async handleFailure(
    channel: ConfirmChannel,
    consumer: Consumer,
    msg: ConsumeMessage,
    event: EventEnvelope,
    error: unknown,
  ): Promise<void> {
    const decision = decideOnFailure(retriesFromHeaders(msg.properties.headers));
    const summary = errorSummary(error);
    const [exchange, routingKey] =
      decision.action === 'retry'
        ? [EXCHANGES.retry, retryRoutingKey(decision.delayLabel, consumer.queue)]
        : [EXCHANGES.dlx, consumer.queue];
    if (decision.action === 'retry') {
      this.logger.warn(
        `${consumer.queue}: falló ${event.type} (${event.eventId}), reintento ${decision.attempt} en ${decision.delayLabel}: ${summary}`,
      );
    } else {
      this.logger.error(
        `${consumer.queue}: ${event.type} (${event.eventId}) falló ${decision.attempt + 1} veces; va a ${deadQueueName(consumer.queue)}: ${summary}`,
      );
    }
    try {
      await new Promise<void>((resolve, reject) => {
        channel.publish(
          exchange,
          routingKey,
          msg.content,
          {
            ...msg.properties,
            persistent: true,
            headers: {
              ...msg.properties.headers,
              [ATTEMPT_HEADER]: decision.attempt,
              [ERROR_HEADER]: summary,
            },
          },
          (err: unknown) =>
            err ? reject(err instanceof Error ? err : new Error(String(err))) : resolve(),
        );
      });
      channel.ack(msg);
    } catch (publishError) {
      // No se pudo dejar el reintento: se devuelve a la cola para no perderlo.
      this.logger.error(
        `${consumer.queue}: no se pudo programar el reintento de ${event.eventId}`,
        publishError as Error,
      );
      channel.nack(msg, false, true);
    }
  }

  private async alreadyProcessed(consumer: string, eventId: string): Promise<boolean> {
    const row = await this.prisma.processedEvent.findUnique({
      where: { consumer_eventId: { consumer, eventId } },
      select: { eventId: true },
    });
    return row !== null;
  }

  private async markProcessed(consumer: string, eventId: string): Promise<void> {
    await this.prisma.processedEvent.createMany({
      data: [{ consumer, eventId }],
      skipDuplicates: true,
    });
  }
}
