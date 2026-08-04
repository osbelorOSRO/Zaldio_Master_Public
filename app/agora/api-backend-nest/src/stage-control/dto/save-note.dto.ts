import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SaveNoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  stage: string;

  @IsString()
  @IsNotEmpty()
  nota: string;
}
