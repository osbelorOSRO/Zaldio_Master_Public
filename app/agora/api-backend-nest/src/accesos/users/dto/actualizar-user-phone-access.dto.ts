import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UserPhoneAccessItemDto {
  @ApiProperty({
    description: 'Número WhatsApp del negocio sin formato estricto.',
    example: '+56 9 1111 1111',
  })
  @IsString()
  @MaxLength(50)
  @Matches(/^[0-9+\s().-]+$/, { message: 'phone inválido' })
  phone!: string;

  @ApiPropertyOptional({
    description: 'Etiqueta opcional para identificar el número.',
    example: 'Ventas principal',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;
}

export class ActualizarUserPhoneAccessDto {
  @ApiProperty({
    type: [UserPhoneAccessItemDto],
    description: 'Lista completa de números permitidos para el usuario.',
  })
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique((item: UserPhoneAccessItemDto) => item.phone)
  @ValidateNested({ each: true })
  @Type(() => UserPhoneAccessItemDto)
  items!: UserPhoneAccessItemDto[];
}
