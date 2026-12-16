import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SlotGenerationModule } from '../availability/slot-generation.module';
import { TeachersModule } from '../teachers/teachers.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

/** Reservas (BE-04). BE-08 suma acá el aviso y la confirmación del pago por transferencia. */
@Module({
  imports: [AuthModule, TeachersModule, SlotGenerationModule],
  controllers: [BookingsController],
  providers: [BookingsService],
})
export class BookingsModule {}
