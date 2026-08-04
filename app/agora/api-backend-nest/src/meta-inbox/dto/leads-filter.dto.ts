import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class LeadsFilterDto {
  /** ISO date string, default: first day of current month */
  @IsOptional()
  @IsString()
  dateFrom?: string;

  /** ISO date string, default: last day of current month */
  @IsOptional()
  @IsString()
  dateTo?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  mode?: string;

  @IsOptional()
  @IsString()
  stage?: string;

  /** Pass 'null' to filter threads with no flow assigned */
  @IsOptional()
  @IsString()
  flow?: string;

  @IsOptional()
  @IsString()
  leadResult?: string;

  @IsOptional()
  @IsString()
  ageRange?: string;

  @IsOptional()
  @IsString()
  sex?: string;

  @IsOptional()
  @IsString()
  lifecycle?: string;

  /** Canal normalizado (vista lead_trazabilidad): WHATSAPP | MARKETPLACE | FANPAGE | INSTAGRAM */
  @IsOptional()
  @IsString()
  canal?: string;

  /** 'con' = solo leads con anuncio; 'sin' = solo orgánicos */
  @IsOptional()
  @IsString()
  anuncio?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 50;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;
}
