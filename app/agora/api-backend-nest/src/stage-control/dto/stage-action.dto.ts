import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class StageActionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  current_stage: string;

  @IsIn(['archivar', 'cerrar'])
  action: 'archivar' | 'cerrar';

  @IsOptional()
  @IsString()
  nota?: string;
}
