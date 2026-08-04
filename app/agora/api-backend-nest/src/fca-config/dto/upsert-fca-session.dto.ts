import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Matches } from 'class-validator';

export class UpsertFcaSessionDto {
  @ApiProperty({
    description:
      'Identificador estable de la sesión (ej. "perfil-1"). Solo letras, números y guiones.',
  })
  @IsString()
  @Matches(/^[a-z0-9-]+$/, {
    message: 'session_key solo admite minúsculas, números y guiones',
  })
  session_key: string;

  @ApiPropertyOptional({ description: 'Nombre visible de la sesión.' })
  @IsOptional()
  @IsString()
  display_name?: string;

  @ApiPropertyOptional({ description: 'Si la sesión debe conectarse.' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ description: 'ID del usuario de Facebook conectado.' })
  @IsOptional()
  @IsString()
  fb_user_id?: string;

  @ApiPropertyOptional({
    description: 'Nombre del usuario de Facebook conectado.',
  })
  @IsOptional()
  @IsString()
  fb_user_name?: string;

  @ApiPropertyOptional({ description: 'App state de la sesión FCA (secreto).' })
  @IsOptional()
  @IsString()
  app_state?: string;
}
