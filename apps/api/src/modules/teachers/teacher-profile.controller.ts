import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MAX_AVATAR_BYTES,
  teacherPaymentInfoSchema,
  teacherProfileUpdateSchema,
  teacherSubjectPricesSchema,
  type TeacherOwnProfileDto,
  type TeacherPaymentInfoDto,
  type TeacherPaymentInfoInput,
  type TeacherProfileUpdateInput,
  type TeacherSubjectPricesInput,
} from '@estudioya/shared';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { AuthGuard } from '../auth/auth.guard';
import type { SessionUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/roles';
import { TeacherProfileService } from './teacher-profile.service';

/**
 * Perfil del profesor autenticado (BE-13). Se registra ANTES que TeachersController para que
 * `teachers/me` no choque con `teachers/:teacherId`.
 */
@Controller('teachers/me')
@UseGuards(AuthGuard)
export class TeacherProfileController {
  constructor(private readonly profiles: TeacherProfileService) {}

  @Get()
  getMine(@CurrentUser() user: SessionUser): Promise<TeacherOwnProfileDto> {
    return this.profiles.getMine(user.id);
  }

  /** Bio y "Acepto consultas posclase". */
  @Patch()
  update(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(teacherProfileUpdateSchema)) body: TeacherProfileUpdateInput,
  ): Promise<TeacherOwnProfileDto> {
    return this.profiles.update(user.id, body);
  }

  /** Agrega una materia o reemplaza sus precios. */
  @Put('subjects/:subjectId')
  upsertSubject(
    @CurrentUser() user: SessionUser,
    @Param('subjectId', ParseUUIDPipe) subjectId: string,
    @Body(new ZodValidationPipe(teacherSubjectPricesSchema)) body: TeacherSubjectPricesInput,
  ): Promise<TeacherOwnProfileDto> {
    return this.profiles.upsertSubject(user.id, subjectId, body);
  }

  @Delete('subjects/:subjectId')
  removeSubject(
    @CurrentUser() user: SessionUser,
    @Param('subjectId', ParseUUIDPipe) subjectId: string,
  ): Promise<TeacherOwnProfileDto> {
    return this.profiles.removeSubject(user.id, subjectId);
  }

  @Get('payment-info')
  getPaymentInfo(@CurrentUser() user: SessionUser): Promise<TeacherPaymentInfoDto> {
    return this.profiles.getPaymentInfo(user.id);
  }

  @Put('payment-info')
  savePaymentInfo(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(teacherPaymentInfoSchema)) body: TeacherPaymentInfoInput,
  ): Promise<TeacherPaymentInfoDto> {
    return this.profiles.savePaymentInfo(user.id, body);
  }

  /** Sube o reemplaza la foto (multipart/form-data: campo `file`, JPG o PNG, hasta 2 MB). */
  @Post('avatar')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_AVATAR_BYTES, files: 1 } }))
  uploadAvatar(
    @CurrentUser() user: SessionUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<TeacherOwnProfileDto> {
    return this.profiles.uploadAvatar(user.id, file);
  }

  @Delete('avatar')
  @HttpCode(204)
  async deleteAvatar(@CurrentUser() user: SessionUser): Promise<void> {
    await this.profiles.deleteAvatar(user.id);
  }
}
