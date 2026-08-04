import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';

export class RegisterExternalTenantDto {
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

  @ApiProperty({ example: 'tenant_clinica_andes' })
  @IsString()
  @MaxLength(120)
  operationalDbName!: string;

  @ApiProperty({ example: 'db.clinica-andes.internal' })
  @IsString()
  @MaxLength(255)
  operationalDbHost!: string;

  @ApiPropertyOptional({ example: 'https://api.clinica-andes.agora.app' })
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
