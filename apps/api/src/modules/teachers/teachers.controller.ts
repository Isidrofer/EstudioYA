import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  teacherReviewsQuerySchema,
  teacherSearchSchema,
  type TeacherProfileDto,
  type TeacherReviewsQuery,
  type TeacherReviewsResponse,
  type TeacherSearchInput,
  type TeacherSearchResponse,
} from '@estudioya/shared';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { TeacherProfileService } from './teacher-profile.service';
import { TeachersService } from './teachers.service';

/** Búsqueda y perfil público de profesores. Rutas públicas (sin sesión). */
@Controller('teachers')
export class TeachersController {
  constructor(
    private readonly teachers: TeachersService,
    private readonly profiles: TeacherProfileService,
  ) {}

  @Get()
  search(
    @Query(new ZodValidationPipe(teacherSearchSchema)) query: TeacherSearchInput,
  ): Promise<TeacherSearchResponse> {
    return this.teachers.search(query);
  }

  /** `teachers/me` vive en TeacherProfileController, que se registra antes que este (el id exige UUID). */
  @Get(':teacherId')
  getProfile(@Param('teacherId', ParseUUIDPipe) teacherId: string): Promise<TeacherProfileDto> {
    return this.teachers.getProfile(teacherId);
  }

  /** Reseñas del perfil público, paginadas (FE-06). Profesor no visible: 404. */
  @Get(':teacherId/reviews')
  listReviews(
    @Param('teacherId', ParseUUIDPipe) teacherId: string,
    @Query(new ZodValidationPipe(teacherReviewsQuerySchema)) query: TeacherReviewsQuery,
  ): Promise<TeacherReviewsResponse> {
    return this.teachers.listReviews(teacherId, query);
  }

  /**
   * Foto de perfil pública (BE-13). La URL que dan los DTOs lleva `?v=` y cambia con cada foto
   * nueva, así que se puede guardar en caché. `Cross-Origin-Resource-Policy: cross-origin` deja que
   * la web (otro origen) la muestre en un <img>; helmet por defecto lo bloquea.
   */
  @Get(':teacherId/avatar')
  @Header('Cache-Control', 'public, max-age=86400')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  getAvatar(@Param('teacherId', ParseUUIDPipe) teacherId: string): Promise<StreamableFile> {
    return this.profiles.getPublicAvatar(teacherId);
  }
}
