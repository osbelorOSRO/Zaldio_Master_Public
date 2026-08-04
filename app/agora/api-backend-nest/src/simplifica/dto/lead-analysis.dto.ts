import {
  IsArray,
  IsIn,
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

/**
 * PATCH parcial del análisis de lead para SIMPLIFICA (diseño técnico v3, 16.12).
 *
 * Comparte la forma del PATCH de N8N (`N8nLeadAnalysisPatchDto`) pero añade la
 * capacidad exclusiva de SIMPLIFICA de fijar `result: 'GANADO' | 'PERDIDO'`
 * (N-P07, bloque 4) — capacidad que N8N NUNCA tuvo y que sigue prohibida en su
 * ruta. Fijar `result` aquí es lo que habilita la transición OPEN→CLOSED del
 * hilo (close-guard del dominio); no se duplica ni se debilita ese guard.
 *
 * `EN_PROCESO` no es un valor aceptado: SIMPLIFICA solo cierra hacia un
 * resultado definitivo. La clasificación de `sex` y el lookup de `age_range`
 * NO ocurren en este endpoint (se resuelven dentro del handler de la acción
 * CREATE_HANDOFF, lado SIMPLIFICA); aquí los campos solo se pasan tal cual.
 */
export class SimplificaLeadAnalysisPatchDto {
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

  /**
   * Resultado de cierre. Exclusivo de SIMPLIFICA: N8N tiene prohibido tocar
   * `result`. Solo se permiten los valores terminales.
   */
  @IsOptional()
  @IsIn(['GANADO', 'PERDIDO'])
  result?: 'GANADO' | 'PERDIDO';
}
