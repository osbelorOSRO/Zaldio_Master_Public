import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class InitMy2faReconfigureDto {
  @ApiProperty({
    description: 'Contraseña actual del usuario autenticado.',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  currentPassword!: string;
}
