import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateLegalDeductionRuleDto {
  @ApiProperty({ enum: ['AFP', 'HEALTH', 'UNEMPLOYMENT', 'OTHER'] })
  @IsIn(['AFP', 'HEALTH', 'UNEMPLOYMENT', 'OTHER'])
  type!: 'AFP' | 'HEALTH' | 'UNEMPLOYMENT' | 'OTHER';

  @ApiProperty({ maxLength: 120 })
  @IsString()
  @MaxLength(120)
  provider_name!: string;

  @ApiProperty({ maxLength: 160 })
  @IsString()
  @MaxLength(160)
  label!: string;

  @ApiProperty({ minimum: 0, maximum: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(100)
  percentage!: number;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  fixed_amount?: number;

  @ApiPropertyOptional({ default: 'TAXABLE_GROSS' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  taxable_base?: string;

  @ApiProperty()
  @IsDateString()
  effective_from!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effective_to?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
