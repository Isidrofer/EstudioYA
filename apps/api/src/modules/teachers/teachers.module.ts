import { Module } from '@nestjs/common';
import { StorageModule } from '../../storage/storage.module';
import { SlotGenerationModule } from '../availability/slot-generation.module';
import { AuthModule } from '../auth/auth.module';
import { TeacherApplicationsController } from './teacher-applications.controller';
import { TeacherApplicationsService } from './teacher-applications.service';
import { AvatarUrls } from './avatar-urls';
import { TeacherProfileController } from './teacher-profile.controller';
import { TeacherProfileService } from './teacher-profile.service';
import { TeachersController } from './teachers.controller';
import { TeachersService } from './teachers.service';

@Module({
  imports: [AuthModule, StorageModule, SlotGenerationModule],
  // TeacherProfileController (`teachers/me`) va antes que TeachersController (`teachers/:teacherId`).
  controllers: [TeacherApplicationsController, TeacherProfileController, TeachersController],
  providers: [TeacherApplicationsService, TeachersService, TeacherProfileService, AvatarUrls],
  exports: [TeacherApplicationsService, TeachersService, TeacherProfileService, AvatarUrls],
})
export class TeachersModule {}
