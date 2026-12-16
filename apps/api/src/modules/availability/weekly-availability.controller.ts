import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  weeklyAvailabilityBlockSchema,
  weeklyAvailabilitySchema,
  type WeeklyAvailabilityBlockDto,
  type WeeklyAvailabilityBlockInput,
  type WeeklyAvailabilityDto,
  type WeeklyAvailabilityInput,
} from '@estudioya/shared';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { AuthGuard } from '../auth/auth.guard';
import type { SessionUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/roles';
import { WeeklyAvailabilityService } from './weekly-availability.service';

/** Agenda semanal del profesor autenticado (BE-01). Horas en hora de Argentina. */
@Controller('teachers/me/weekly-availability')
@UseGuards(AuthGuard)
export class WeeklyAvailabilityController {
  constructor(private readonly availability: WeeklyAvailabilityService) {}

  @Get()
  getMine(@CurrentUser() user: SessionUser): Promise<WeeklyAvailabilityDto> {
    return this.availability.getMine(user.id);
  }

  /** Reemplaza la agenda completa ("Guardar agenda"). `{ blocks: [] }` la vacía. */
  @Put()
  replaceAll(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(weeklyAvailabilitySchema)) body: WeeklyAvailabilityInput,
  ): Promise<WeeklyAvailabilityDto> {
    return this.availability.replaceAll(user.id, body);
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(weeklyAvailabilityBlockSchema)) body: WeeklyAvailabilityBlockInput,
  ): Promise<WeeklyAvailabilityBlockDto> {
    return this.availability.create(user.id, body);
  }

  /** Reemplaza un bloque. */
  @Put(':blockId')
  update(
    @CurrentUser() user: SessionUser,
    @Param('blockId', ParseUUIDPipe) blockId: string,
    @Body(new ZodValidationPipe(weeklyAvailabilityBlockSchema)) body: WeeklyAvailabilityBlockInput,
  ): Promise<WeeklyAvailabilityBlockDto> {
    return this.availability.update(user.id, blockId, body);
  }

  @Delete(':blockId')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: SessionUser,
    @Param('blockId', ParseUUIDPipe) blockId: string,
  ): Promise<void> {
    await this.availability.remove(user.id, blockId);
  }
}
