import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsIn,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  employee_role_type,
  employee_status,
  employment_modality,
} from '@prisma/client';

export class UpsertEmployeeProfileDto {
  @ApiProperty({
    description:
      'ID del usuario asociado al colaborador. En endpoints REST se toma desde la ruta.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  user_id?: number;

  @ApiPropertyOptional({ enum: employee_status })
  @IsOptional()
  @IsEnum(employee_status)
  status?: employee_status;

  @ApiPropertyOptional({ enum: employee_role_type })
  @IsOptional()
  @IsEnum(employee_role_type)
  role_type?: employee_role_type;

  @ApiPropertyOptional({
    description: 'ID del usuario supervisor. Null limpia la asignación.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  supervisor_user_id?: number | null;

  @ApiPropertyOptional({ description: 'Fecha de ingreso laboral.' })
  @IsOptional()
  @IsDateString()
  hire_date?: string | null;

  @ApiPropertyOptional({
    enum: ['INDEFINITE', 'FIXED_TERM', 'WORK_OR_SERVICE'],
  })
  @IsOptional()
  @IsIn(['INDEFINITE', 'FIXED_TERM', 'WORK_OR_SERVICE'])
  contract_type?: 'INDEFINITE' | 'FIXED_TERM' | 'WORK_OR_SERVICE';

  @ApiPropertyOptional({ enum: employment_modality })
  @IsOptional()
  @IsEnum(employment_modality)
  payment_modality?: employment_modality;

  @ApiPropertyOptional({ minimum: 1, maximum: 45 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(45)
  weekly_hours?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  base_salary?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  fixed_gratification?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  health_provider?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  pension_provider?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  compensation_fund?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  unemployment_insurance?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  mutual_provider?: string | null;
}
