import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class ChangeMyPasswordDto {
  @ApiProperty({
    description: 'Contraseña actual del usuario autenticado.',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  currentPassword!: string;

  @ApiProperty({
    description: 'Nueva contraseña.',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  newPassword!: string;

  @ApiProperty({
    description: 'Confirmación de la nueva contraseña.',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  confirmarPassword!: string;
}
