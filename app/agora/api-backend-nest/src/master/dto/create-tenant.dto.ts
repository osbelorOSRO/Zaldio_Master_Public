import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateTenantDto {
  @ApiProperty({ example: 'clinica-andes' })
  @IsString()
  @MaxLength(30)
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  id!: string;

  @ApiProperty({ example: 'Clinica Andes' })
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'clinica-andes' })
  @IsString()
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  subdomain!: string;

  @ApiPropertyOptional({ enum: ['internal', 'external'], default: 'internal' })
  @IsOptional()
  @IsIn(['internal', 'external'])
  dbMode?: 'internal' | 'external';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  operationalDbName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  operationalDbHost?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  backendUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  frontendPublicUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  websocketPublicUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  waPublicUrl?: string;
}
