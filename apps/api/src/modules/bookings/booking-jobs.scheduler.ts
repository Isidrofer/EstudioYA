import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BookingJobsService } from './booking-jobs.service';

const EVERY_MS = 60_000;

/**
 * Corre BookingJobsService cada minuto (BE-08). Con timers, sin dependencias, igual que la
 * generación de horarios (BE-02); cuando exista la mensajería (BE-05) se puede pasar a colas con TTL.
 * Se apaga con `SCHEDULED_JOBS_ENABLED=false`.
 */
@Injectable()
export class BookingJobsScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(BookingJobsScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly jobs: BookingJobsService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.get<string>('SCHEDULED_JOBS_ENABLED') === 'false') return;
    this.timer = setInterval(() => void this.tick(), EVERY_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.running) return; // si una corrida tarda más de un minuto, no se superponen
    this.running = true;
    try {
      const r = await this.jobs.runAll();
      if (
        r.expired + r.reminded + r.cancelledUnconfirmed + r.cancelledGroups + r.classReminders >
        0
      ) {
        this.logger.log(
          `Reservas: ${r.expired} vencidas, ${r.reminded} recordatorios de pago, ${r.cancelledUnconfirmed} canceladas sin confirmar, ${r.cancelledGroups} grupales canceladas, ${r.classReminders} recordatorios de clase`,
        );
      }
    } catch (error) {
      this.logger.error('Falló el job de reservas', error as Error);
    } finally {
      this.running = false;
    }
  }
}
