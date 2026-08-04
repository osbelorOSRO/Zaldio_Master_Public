import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SendStickerDto {
  @ApiProperty({ description: 'URL del sticker a enviar.' })
  @IsNotEmpty()
  @IsUrl({ require_tld: false })
  url: string;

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
