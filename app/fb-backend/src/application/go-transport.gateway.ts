import WebSocket from 'ws';
import axios from 'axios';
import { env } from '../config/env';
import { HandleGoEventUseCase } from './use-cases/handle-go-event.usecase';
import { logger } from '../logger';
import { getRequestId } from '../request-context';

export class GoTransportGateway {
  private ws: WebSocket | null = null;
  private wsConnected = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelay = 3000;

  // fb-go maneja el estado habilitado/deshabilitado por sesión internamente
  // (varias sesiones de Facebook pueden convivir en el mismo proceso), así
  // que fb-backend ya no gatea la conexión WS contra una única sesión.
  async connect(): Promise<void> {
    this.connectWebSocket();
  }

  private connectWebSocket(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const wsUrl = env.goTransportWsUrl;
    logger.info('Conectando WebSocket a Go transport', { url: wsUrl });

    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.on('open', () => {
      this.wsConnected = true;
      this.reconnectDelay = 3000;
      logger.info('WebSocket Go transport conectado');
    });

    ws.on('message', async (raw: WebSocket.RawData) => {
      try {
        const data = JSON.parse(raw.toString());
        const handler = new HandleGoEventUseCase();
        await handler.execute(data);
      } catch (err) {
        logger.error('Error procesando evento de Go transport', { error: String(err) });
      }
    });

    ws.on('close', () => {
      this.wsConnected = false;
      logger.warn('WebSocket cerrado — reconectando', { delaySec: this.reconnectDelay / 1000 });
      this.scheduleReconnect();
    });

    ws.on('error', (err: Error) => {
      logger.error('WebSocket error', { message: err.message });
    });
  }

  private scheduleReconnect(): void {
    this.reconnectTimer = setTimeout(() => {
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, 60000);
      this.connectWebSocket();
    }, this.reconnectDelay);
  }

  async sendMessage(
    sessionKey: string,
    threadID: string,
    text: string,
  ): Promise<unknown> {
    const response = await axios.post(
      `${env.goTransportHttpUrl}/send`,
      { sessionKey, threadID, message: text },
      {
        headers: {
          'x-internal-token': env.fcaInternalToken,
          ...(getRequestId() ? { 'X-Request-Id': getRequestId() } : {}),
        },
        timeout: 15000,
      },
    );
    return response.data;
  }

  isConnected(): boolean {
    return this.wsConnected;
  }
}
