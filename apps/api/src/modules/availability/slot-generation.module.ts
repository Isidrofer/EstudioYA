import { Module } from '@nestjs/common';
import { SlotGenerationService } from './slot-generation.service';

/**
 * Solo el generador de horarios (BE-02), sin controladores. Lo importan AvailabilityModule (al guardar
 * la agenda) y TeachersModule (al cambiar precios), sin dependencia circular entre ellos.
 */
@Module({
  providers: [SlotGenerationService],
  exports: [SlotGenerationService],
})
export class SlotGenerationModule {}
