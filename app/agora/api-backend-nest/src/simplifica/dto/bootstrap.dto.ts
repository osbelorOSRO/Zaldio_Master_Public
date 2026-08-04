import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class SimplificaBootstrapRequestDto {
  @ApiProperty({ description: 'session_id del hilo (threads.session_id).' })
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @ApiProperty({ description: 'actor_external_id del hilo.' })
  @IsString()
  @IsNotEmpty()
  actorId!: string;

  @ApiPropertyOptional({ description: 'Canal del hilo (informativo).' })
  @IsOptional()
  @IsString()
  channel?: string;
}
