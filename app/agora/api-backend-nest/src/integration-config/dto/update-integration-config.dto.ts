import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';

export class UpdateIntegrationConfigDto {
  @IsOptional()
  @IsBoolean()
  welcome_enabled?: boolean;

  @IsOptional()
  @IsString()
  welcome_text?: string | null;

  @IsOptional()
  @IsBoolean()
  simplifica_enabled?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  enabled_tramites?: string[] | null;
}
