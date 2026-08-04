import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class ConfirmMy2faReconfigureDto {
  @ApiProperty({
    description: 'Código TOTP de 6 dígitos generado por la nueva app.',
    example: '123456',
  })
  @Matches(/^\d{6}$/)
  totpCode!: string;
}
