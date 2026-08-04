import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { BaileysIngressService } from './baileys-ingress.service';
import { BaileysIngressEnvelopeDto } from './dto/baileys-ingress-envelope.dto';
import { BaileysInternalTokenGuard } from '../shared/guards';

@ApiTags('Interno')
@Controller('internal/baileys')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class BaileysIngressController {
  constructor(private readonly ingress: BaileysIngressService) {}

  @Post('events')
  @UseGuards(BaileysInternalTokenGuard)
  @ApiOperation({
    summary: 'Recibir evento Baileys',
    description:
      'Endpoint interno para recibir eventos entrantes desde el wa-backend (Baileys).',
  })
  @ApiResponse({ status: 201, description: 'Evento procesado' })
  async receiveEvent(@Body() body: BaileysIngressEnvelopeDto) {
    return this.ingress.ingestEnvelope(body);
  }
}
