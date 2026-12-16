import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  teacherAvailabilityQuerySchema,
  type TeacherAvailabilityDto,
  type TeacherAvailabilityQuery,
} from '@estudioya/shared';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { AvailableSlotsService } from './available-slots.service';

/** Horarios reservables de un profesor (BE-02). Ruta pública. */
@Controller('teachers/:teacherId/availability')
export class AvailableSlotsController {
  constructor(private readonly slots: AvailableSlotsService) {}

  @Get()
  list(
    @Param('teacherId', ParseUUIDPipe) teacherId: string,
    @Query(new ZodValidationPipe(teacherAvailabilityQuerySchema)) query: TeacherAvailabilityQuery,
  ): Promise<TeacherAvailabilityDto> {
    return this.slots.listForTeacher(teacherId, query);
  }
}
