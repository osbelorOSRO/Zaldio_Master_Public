import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const LEAD_TYPE = ['DESCONOCIDO', 'LEAD', 'ORGANICO'] as const;
const AGE_RANGE = [
  'NO_DEFINIDO',
  'RANGO_18_24',
  'RANGO_25_34',
  'RANGO_35_44',
  'RANGO_45_54',
  'RANGO_55_64',
  'RANGO_65_PLUS',
] as const;
const SEX = ['NO_IDENTIFICADO', 'MASCULINO', 'FEMENINO'] as const;

export class N8nLeadAnalysisUpsertDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  sessionId: string;

  @IsOptional()
  @IsIn(LEAD_TYPE)
  leadType?: string;

  @IsOptional()
  @IsIn(AGE_RANGE)
  ageRange?: string;

  @IsOptional()
  @IsIn(SEX)
  sex?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  customerType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  purchaseIntent?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  verbalizationTags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  verbalizationText?: string;
}
