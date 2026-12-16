import { Module } from '@nestjs/common';
import { StorageModule } from '../../storage/storage.module';
import { AuthModule } from '../auth/auth.module';
import { SlotGenerationModule } from '../availability/slot-generation.module';
import { TeachersModule } from '../teachers/teachers.module';
import { BookingJobsScheduler } from './booking-jobs.scheduler';
import { BookingJobsService } from './booking-jobs.service';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

/** Reservas (BE-04), pago por transferencia y jobs de reservas (BE-08). */
@Module({
  imports: [AuthModule, TeachersModule, SlotGenerationModule, StorageModule],
  controllers: [BookingsController],
  providers: [BookingsService, BookingJobsService, BookingJobsScheduler],
})
export class BookingsModule {}
