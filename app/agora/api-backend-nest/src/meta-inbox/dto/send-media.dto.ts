import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SendMediaDto {
  @ApiPropertyOptional({
    description: 'Caption opcional para el archivo multimedia.',
    maxLength: 4000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  caption?: string;

  @ApiPropertyOptional({
    description:
      'Clave idempotente estable por intento lógico de envío. Si se repite, no reenvía externamente.',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  idempotencyKey?: string;
}
