import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { FcaIngressService } from './fca-ingress.service';
import { FcaIngressEnvelopeDto } from './dto/fca-ingress-envelope.dto';
import { FcaInternalTokenGuard } from '../shared/guards';

@ApiTags('Interno')
@Controller('internal/fca')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class FcaIngressController {
  constructor(private readonly ingress: FcaIngressService) {}

  @Post('events')
  @UseGuards(FcaInternalTokenGuard)
  @ApiOperation({
    summary: 'Recibir evento FCA',
    description:
      'Endpoint interno para recibir eventos entrantes desde el fb-backend (FCA Facebook).',
  })
  @ApiResponse({ status: 201, description: 'Evento procesado' })
  async receiveEvent(@Body() body: FcaIngressEnvelopeDto) {
    return this.ingress.ingestEnvelope(body);
  }
}
