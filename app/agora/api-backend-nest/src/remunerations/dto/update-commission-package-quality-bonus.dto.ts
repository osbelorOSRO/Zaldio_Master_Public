import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt } from 'class-validator';

export const QUALITY_BONUS_OPTIONS = [0, 50000, 80000, 100000] as const;

export type QualityBonusAmount = (typeof QUALITY_BONUS_OPTIONS)[number];

export class UpdateCommissionPackageQualityBonusDto {
  @ApiProperty({ enum: QUALITY_BONUS_OPTIONS })
  @Type(() => Number)
  @IsInt()
  @IsIn(QUALITY_BONUS_OPTIONS)
  amount!: QualityBonusAmount;
}
