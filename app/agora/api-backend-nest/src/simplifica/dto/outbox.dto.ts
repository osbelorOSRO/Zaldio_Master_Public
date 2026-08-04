import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class SimplificaOutboxClaimDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  staleInFlightSeconds?: number;
}

export class SimplificaOutboxCompleteDto {
  @ApiProperty()
  @IsUUID()
  actionId!: string;

  @ApiProperty({ enum: ['delivered', 'failed', 'dead_letter'] })
  @IsIn(['delivered', 'failed', 'dead_letter'])
  status!: 'delivered' | 'failed' | 'dead_letter';

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  nextAttemptAt?: string;
}
