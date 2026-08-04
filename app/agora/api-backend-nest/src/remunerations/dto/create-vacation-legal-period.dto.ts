import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateVacationLegalPeriodDto {
  @ApiProperty({ description: 'Inicio del período legal (YYYY-MM-DD).' })
  @IsDateString()
  period_start: string;

  @ApiProperty({ description: 'Fin del período legal (YYYY-MM-DD).' })
  @IsDateString()
  period_end: string;

  @ApiProperty({
    minimum: 1,
    description: 'Días hábiles de vacaciones del período.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  total_days: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string | null;
}
