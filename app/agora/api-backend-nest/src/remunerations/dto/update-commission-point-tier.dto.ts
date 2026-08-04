import { PartialType } from '@nestjs/swagger';
import { CreateCommissionPointTierDto } from './create-commission-point-tier.dto';

export class UpdateCommissionPointTierDto extends PartialType(
  CreateCommissionPointTierDto,
) {}
