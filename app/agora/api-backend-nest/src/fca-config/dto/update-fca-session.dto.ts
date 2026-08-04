import { PartialType } from '@nestjs/swagger';
import { UpsertFcaSessionDto } from './upsert-fca-session.dto';

export class UpdateFcaSessionDto extends PartialType(UpsertFcaSessionDto) {}
