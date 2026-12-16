import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { addDays, AR_TIME_ZONE, localDate, zonedToUtc } from '../../common/time-zone';
import { SlotGenerationService } from './slot-generation.service';

/** Hora local (Argentina) del job diario: 03:00, con poco uso. */
const DAILY_RUN_MINUTE = 3 * 60;
/** Espera después de arrancar la API antes de la primera corrida. */
const STARTUP_DELAY_MS = 10_000;

/**
 * Job diario de BE-02: suma un día al horizonte de horarios y aplica cambios de precio o de agenda
 * que no se hayan sincronizado. Corre una vez al arrancar la API y todos los días a las 03:00 (Argentina).
 * Sin dependencias: usa timers. Si hay varias instancias de la API corre en todas, y no pasa nada:
 * la sincronización es idempotente y tiene un lock por profesor.
 * Se apaga con `SCHEDULED_JOBS_ENABLED=false` (por ejemplo, en una instancia solo para tests).
 */
@Injectable()
export class SlotGenerationScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SlotGenerationScheduler.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly generator: SlotGenerationService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.get<string>('SCHEDULED_JOBS_ENABLED') === 'false') {
      this.logger.log('Jobs programados apagados (SCHEDULED_JOBS_ENABLED=false)');
      return;
    }
    this.schedule(STARTUP_DELAY_MS);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  private schedule(delayMs: number): void {
    this.timer = setTimeout(() => void this.runAndReschedule(), delayMs);
    this.timer.unref();
  }

  private async runAndReschedule(): Promise<void> {
    try {
      const r = await this.generator.syncAll();
      this.logger.log(
        `Horarios sincronizados: ${r.teachers} profesor(es), ${r.created} creados, ${r.removed} quitados, ${r.failed} con error`,
      );
    } catch (error) {
      this.logger.error('Falló la generación diaria de horarios', error as Error);
    } finally {
      this.schedule(msUntilNextDailyRun(new Date()));
    }
  }
}

/** Milisegundos hasta las próximas 03:00 en hora de Argentina. */
export function msUntilNextDailyRun(now: Date): number {
  const today = localDate(now, AR_TIME_ZONE);
  let next = zonedToUtc(today, DAILY_RUN_MINUTE, AR_TIME_ZONE);
  if (next <= now) next = zonedToUtc(addDays(today, 1), DAILY_RUN_MINUTE, AR_TIME_ZONE);
  return next.getTime() - now.getTime();
}
