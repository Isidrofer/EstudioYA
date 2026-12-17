import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { toEnvelope, type OutboxRow } from './envelope';
import { RabbitMqService } from './rabbitmq.service';

/** Cada cuánto busca eventos nuevos en el outbox. */
const POLL_MS = 1_000;
/** Espera después de un error (ej. la base no responde), para no llenar el log cada segundo. */
const ERROR_BACKOFF_MS = 15_000;
/** Eventos por vuelta. Si llena el lote, vuelve a buscar enseguida. */
const BATCH_SIZE = 100;
/** Cada cuánto borra lo viejo (eventos publicados y eventos procesados por los consumers). */
const CLEANUP_EVERY_MS = 60 * 60_000;
/** Cuánto se guardan los eventos ya publicados y los procesados, para revisar problemas. */
export const RETENTION_DAYS = 30;

/**
 * Publicador del patrón outbox (BE-05, docs/ARCHITECTURE.md §9 regla 1). Lee de `outbox_events`
 * los eventos sin publicar en orden de creación, los publica en RabbitMQ esperando la confirmación
 * del broker y les pone `publishedAt`. Si una publicación falla, suma `attempts` y corta la vuelta
 * (se reintenta en la siguiente), así no se adelantan eventos posteriores.
 *
 * Garantía: al menos una vez. Toma las filas con `FOR UPDATE SKIP LOCKED`, así que varias instancias
 * de la API pueden correrlo a la vez sin publicar dos veces el mismo lote; un evento se puede repetir
 * solo si la API se corta entre la confirmación y el `UPDATE`, y los consumers lo descartan por `eventId`.
 */
@Injectable()
export class OutboxPublisher implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxPublisher.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private stopped = false;
  private lastCleanup = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbit: RabbitMqService,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.rabbit.enabled) return;
    this.schedule(POLL_MS);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  /** Eventos que todavía no se publicaron (para `/health`). */
  pendingCount(): Promise<number> {
    return this.prisma.outboxEvent.count({ where: { publishedAt: null } });
  }

  private schedule(ms: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick(), ms);
    this.timer.unref();
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    let next = POLL_MS;
    try {
      if (this.rabbit.isReady) {
        if ((await this.publishBatch()) === BATCH_SIZE) next = 0;
        await this.cleanupIfDue();
      }
    } catch (error) {
      this.logger.error(
        `Falló el publicador del outbox; reintenta en ${ERROR_BACKOFF_MS / 1000} s`,
        error as Error,
      );
      next = ERROR_BACKOFF_MS;
    } finally {
      this.running = false;
      this.schedule(next);
    }
  }

  /** Publica un lote. Devuelve cuántos eventos tomó (publicados o no). */
  async publishBatch(): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<OutboxRow[]>`
          SELECT id, "routingKey", payload, "createdAt" FROM outbox_events
          WHERE "publishedAt" IS NULL
          ORDER BY "createdAt", id
          LIMIT ${BATCH_SIZE}
          FOR UPDATE SKIP LOCKED`;
        const published: string[] = [];
        for (const row of rows) {
          try {
            await this.rabbit.publish(toEnvelope(row));
            published.push(row.id);
          } catch (error) {
            await tx.$executeRaw`UPDATE outbox_events SET attempts = attempts + 1 WHERE id = ${row.id}::uuid`;
            this.logger.warn(
              `No se pudo publicar ${row.routingKey} (${row.id}); se reintenta: ${(error as Error).message}`,
            );
            break;
          }
        }
        if (published.length > 0) {
          await tx.$executeRaw`
            UPDATE outbox_events SET "publishedAt" = now(), attempts = attempts + 1
            WHERE id = ANY(${published}::uuid[])`;
        }
        return rows.length;
      },
      // Publicar con confirmación puede tardar un poco más que el máximo por defecto de Prisma (5 s).
      { timeout: 60_000, maxWait: 10_000 },
    );
  }

  /** Una vez por hora borra los eventos publicados y procesados de hace más de 30 días. */
  private async cleanupIfDue(): Promise<void> {
    if (Date.now() - this.lastCleanup < CLEANUP_EVERY_MS) return;
    this.lastCleanup = Date.now();
    const before = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60_000);
    const outbox = await this.prisma.outboxEvent.deleteMany({
      where: { publishedAt: { lt: before } },
    });
    const processed = await this.prisma.processedEvent.deleteMany({
      where: { processedAt: { lt: before } },
    });
    if (outbox.count + processed.count > 0) {
      this.logger.log(
        `Limpieza: ${outbox.count} evento(s) publicados y ${processed.count} procesados de hace más de ${RETENTION_DAYS} días`,
      );
    }
  }
}
