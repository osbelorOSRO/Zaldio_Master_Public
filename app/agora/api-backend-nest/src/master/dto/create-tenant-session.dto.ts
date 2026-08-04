import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateTenantSessionDto {
  @ApiProperty({ example: 'clinica-andes-main' })
  @IsString()
  @MaxLength(120)
  sessionId!: string;

  @ApiPropertyOptional({ example: 'auth-sessions/clinica-andes-main' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  authFolder?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  start?: boolean;

  @ApiPropertyOptional({ example: '56911111111' })
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{8,20}$/)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;
}
