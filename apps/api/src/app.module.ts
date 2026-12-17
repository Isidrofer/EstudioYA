import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HealthController } from './health/health.controller';
import { MessagingModule } from './messaging/messaging.module';
import { AdminModule } from './modules/admin/admin.module';
import { AvailabilityModule } from './modules/availability/availability.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SupportModule } from './modules/support/support.module';
import { TeachersModule } from './modules/teachers/teachers.module';
import { PrismaModule } from './prisma/prisma.module';

/**
 * Módulo raíz. Los módulos de dominio viven en src/modules/.
 * Pendientes: payments (suscripciones), chat, reviews.
 * Ver docs/ARCHITECTURE.md, sección 4.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    // Límite general: 120 solicitudes por minuto (ARCHITECTURE §6, regla 22).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    MessagingModule,
    AuthModule,
    CatalogModule,
    TeachersModule,
    AvailabilityModule,
    BookingsModule,
    AdminModule,
    SupportModule,
    NotificationsModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
