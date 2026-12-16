import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TeachersModule } from '../teachers/teachers.module';
import { AvailableSlotsController } from './available-slots.controller';
import { AvailableSlotsService } from './available-slots.service';
import { SlotGenerationScheduler } from './slot-generation.scheduler';
import { SlotGenerationModule } from './slot-generation.module';
import { WeeklyAvailabilityController } from './weekly-availability.controller';
import { WeeklyAvailabilityService } from './weekly-availability.service';

/**
 * Disponibilidad de los profesores. BE-01: agenda semanal (`teachers/me/weekly-availability`).
 * BE-02: generación y sincronización de los horarios reservables (`availability_slots`), job diario
 * y consulta pública (`teachers/:teacherId/availability`).
 */
@Module({
  imports: [AuthModule, TeachersModule, SlotGenerationModule],
  controllers: [WeeklyAvailabilityController, AvailableSlotsController],
  providers: [WeeklyAvailabilityService, SlotGenerationScheduler, AvailableSlotsService],
  exports: [WeeklyAvailabilityService],
})
export class AvailabilityModule {}
