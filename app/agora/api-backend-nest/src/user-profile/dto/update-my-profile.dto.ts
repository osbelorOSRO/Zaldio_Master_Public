import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class UpdateMyProfileDto {
  @ApiPropertyOptional({
    description: 'Nombre del usuario autenticado.',
    maxLength: 120,
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nombre?: string;

  @ApiPropertyOptional({
    description: 'Apellido del usuario autenticado.',
    maxLength: 120,
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  apellido?: string;

  @ApiPropertyOptional({
    description: 'Email del usuario autenticado.',
    maxLength: 200,
  })
  @IsOptional()
  @ValidateIf((o) => !!o.email)
  @IsEmail()
  @MaxLength(200)
  email?: string;

  @ApiPropertyOptional({
    description: 'Telefono del usuario autenticado.',
    maxLength: 30,
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  telefono?: string;
}
