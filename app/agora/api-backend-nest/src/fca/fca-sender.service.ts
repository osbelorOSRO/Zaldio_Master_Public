import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import type { FcaSendMessage, FcaSendAttachment } from '@agora/contracts/fb';

@Injectable()
export class FcaSenderService {
  private readonly logger = new Logger(FcaSenderService.name);

  constructor(private readonly config: ConfigService) {}

  private getGatewayUrl(): string {
    const url = this.config.get<string>('FCA_BACKEND_URL');
    if (!url) throw new Error('Missing required env FCA_BACKEND_URL');
    return url;
  }

  private getInternalToken(): string {
    const internalToken = this.config.get<string>('FCA_INTERNAL_TOKEN');
    if (!internalToken)
      throw new InternalServerErrorException(
        'Missing required env FCA_INTERNAL_TOKEN',
      );
    return internalToken;
  }

  async sendAttachment(
    sessionKey: string,
    threadID: string,
    mediaUrl: string,
    caption?: string,
  ): Promise<unknown> {
    const gatewayUrl = this.getGatewayUrl();
    const internalToken = this.getInternalToken();

    try {
      const body: FcaSendAttachment = {
        sessionKey,
        threadID,
        mediaUrl,
        caption,
      };
      const response = await axios.post(`${gatewayUrl}/enviar-adjunto`, body, {
        headers: {
          'Content-Type': 'application/json',
          'x-internal-token': internalToken,
        },
        timeout: 30000,
      });
      this.logger.log(`Adjunto FCA enviado threadID=${threadID}`);
      return response.data;
    } catch (error: unknown) {
      const err = error as { message: string; response?: { status: number } };
      this.logger.error(`Error al enviar adjunto FCA: ${err.message}`, {
        threadID,
        status: err.response?.status,
      });
      throw new InternalServerErrorException(
        'No se pudo enviar el adjunto por Facebook',
      );
    }
  }

  async sendMessage(
    sessionKey: string,
    threadID: string,
    text: string,
  ): Promise<unknown> {
    const gatewayUrl = this.getGatewayUrl();
    const endpoint = `${gatewayUrl}/enviar-mensaje`;
    const internalToken = this.getInternalToken();

    try {
      const body: FcaSendMessage = { sessionKey, threadID, text };
      const response = await axios.post(endpoint, body, {
        headers: {
          'Content-Type': 'application/json',
          'x-internal-token': internalToken,
        },
        timeout: 10000,
      });

      this.logger.log(`Mensaje FCA enviado threadID=${threadID}`);
      return response.data;
    } catch (error: unknown) {
      const err = error as { message: string; response?: { status: number } };
      this.logger.error(`Error al enviar mensaje FCA: ${err.message}`, {
        endpoint,
        status: err.response?.status,
      });
      throw new InternalServerErrorException(
        'No se pudo enviar el mensaje por Facebook',
      );
    }
  }
}
