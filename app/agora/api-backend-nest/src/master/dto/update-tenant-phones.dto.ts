import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateTenantPhoneItemDto {
  @ApiProperty({ example: '56911111111' })
  @IsString()
  @Matches(/^\+?[0-9]{8,20}$/)
  phone!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;

  @ApiPropertyOptional({ example: 'agora-core-main' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sessionId?: string;
}

export class UpdateTenantPhonesDto {
  @ApiProperty({ type: [UpdateTenantPhoneItemDto] })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => UpdateTenantPhoneItemDto)
  items!: UpdateTenantPhoneItemDto[];
}
