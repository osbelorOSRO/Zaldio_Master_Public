import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AdvanceStageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  current_stage: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  selected_option: string;

  @IsIn(['avanzar'])
  action: 'avanzar';
}
