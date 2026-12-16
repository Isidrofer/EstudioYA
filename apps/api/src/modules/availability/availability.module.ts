import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TeachersModule } from '../teachers/teachers.module';
import { WeeklyAvailabilityController } from './weekly-availability.controller';
import { WeeklyAvailabilityService } from './weekly-availability.service';

/**
 * Disponibilidad de los profesores. BE-01: agenda semanal (`teachers/me/weekly-availability`).
 * BE-02 suma acá la generación de los horarios reservables (`availability_slots`).
 */
@Module({
  imports: [AuthModule, TeachersModule],
  controllers: [WeeklyAvailabilityController],
  providers: [WeeklyAvailabilityService],
  exports: [WeeklyAvailabilityService],
})
export class AvailabilityModule {}
