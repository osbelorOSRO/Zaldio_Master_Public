import { Module } from '@nestjs/common';
import { MasterUserProfileController } from './master-user-profile.controller';
import { MasterUserProfileService } from './master-user-profile.service';
import { MasterMinioService } from './master-minio.service';
import { MasterUserProfileRepository } from './repositories/master-user-profile.repository';

/** Fork de UserProfileModule para master: storage propio (MasterMinioService). */
@Module({
  controllers: [MasterUserProfileController],
  providers: [
    MasterUserProfileRepository,
    MasterUserProfileService,
    MasterMinioService,
  ],
})
export class MasterUserProfileModule {}
