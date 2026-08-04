import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateVacationRequestDto {
  @ApiProperty({ description: 'ID del período legal al que pertenece.' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  legal_period_id: number;

  @ApiProperty({ description: 'Fecha de inicio del disfrute (YYYY-MM-DD).' })
  @IsDateString()
  start_date: string;

  @ApiProperty({ description: 'Fecha de fin del disfrute (YYYY-MM-DD).' })
  @IsDateString()
  end_date: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string | null;
}
