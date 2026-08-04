// src/websocket-notifier/websocket-notifier.service.ts
// nestjs-doctor-ignore-file security/no-exposed-stack-trace -- error.stack se pasa como segundo argumento a Logger.error() (API estándar de Nest para loguear internamente); ningún método de esta clase re-lanza ni devuelve el error, todos retornan Promise<void> y lo swallean tras loguear
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { getRuntimeSecret } from '../shared/runtime-secrets';
import { IWebsocketNotifierGateway } from './interfaces/websocket-notifier-gateway.interface';
import { getCurrentTenantId } from '../shared/tenant-context';
import type {
  NotifyMetaInboxMessageNew,
  NotifyMetaInboxThreadUpsert,
  NotifyFcaMqttStatus,
  NotifyGlobito,
} from '@agora/contracts/websocket';

@Injectable()
export class WebsocketNotifierService implements IWebsocketNotifierGateway {
  private readonly logger = new Logger(WebsocketNotifierService.name);
  private readonly baseUrl: string;
  private readonly tenantId = getCurrentTenantId();

  constructor(
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
  ) {
    this.baseUrl = this.config.get<string>('WS_SERVER') || '';
  }

  private getApiKey(): Promise<string> {
    return getRuntimeSecret('API_KEY_WS');
  }

  private isMetaInboxDebugEnabled(): boolean {
    return this.config.get<string>('WS_META_INBOX_DEBUG') === 'true';
  }

  private logMetaInboxDebug(
    event: 'message-new' | 'thread-upsert',
    payload: Record<string, unknown>,
  ): void {
    if (!this.isMetaInboxDebugEnabled()) return;

    const summary = {
      tenantId: this.tenantId,
      sessionId:
        typeof payload.sessionId === 'string' ? payload.sessionId : null,
      objectType:
        typeof payload.objectType === 'string' ? payload.objectType : null,
      externalEventId:
        typeof payload.externalEventId === 'string'
          ? payload.externalEventId
          : null,
      messageExternalId:
        typeof payload.messageExternalId === 'string'
          ? payload.messageExternalId
          : null,
      direction:
        typeof payload.direction === 'string' ? payload.direction : null,
      occurredAt:
        typeof payload.occurredAt === 'string' ? payload.occurredAt : null,
      lastMessageAt:
        typeof payload.lastMessageAt === 'string'
          ? payload.lastMessageAt
          : null,
      lastMessageText:
        typeof payload.lastMessageText === 'string'
          ? payload.lastMessageText
          : null,
    };

    this.logger.debug(
      `[DEBUG-metaInboxNotifier] ${event} ${JSON.stringify(summary)}`,
    );

    if (event === 'message-new' && !summary.externalEventId) {
      this.logger.warn(
        `[DEBUG-metaInboxNotifier] message-new sin externalEventId ${JSON.stringify(summary)}`,
      );
    }
  }

  private withTenantPayload<T extends Record<string, unknown>>(
    payload: T,
  ): T & { tenantId: string } {
    return {
      ...payload,
      tenantId: this.tenantId,
    };
  }

  async notificarCambioEstado(
    clienteId: string,
    estadoActual: number,
    etiquetaActual: string,
  ): Promise<void> {
    try {
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/cambio-estado`;
      await firstValueFrom(
        this.httpService.post(
          url,
          this.withTenantPayload({
            clienteId,
            estadoActual,
            etiquetaActual,
            timestamp: new Date().toISOString(),
          }),
          { headers: { 'x-api-key': apiKey } },
        ),
      );
      this.logger.log(
        `✅ Notificado cambio de estado para cliente ${clienteId} → ${etiquetaActual}`,
      );
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando cambio de estado: ${error.message}`,
        error.stack,
      );
    }
  }

  async notificarClienteCreado(
    clienteId: string,
    tipoId: string,
    nombre: string,
    fotoPerfil?: string,
  ): Promise<void> {
    try {
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/cliente-creado`;
      await firstValueFrom(
        this.httpService.post(
          url,
          this.withTenantPayload({
            clienteId,
            tipoId,
            nombre,
            fotoPerfil,
            timestamp: new Date().toISOString(),
          }),
          { headers: { 'x-api-key': apiKey } },
        ),
      );
      this.logger.log(`✅ Notificado cliente creado: ${clienteId} (${nombre})`);
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando cliente creado: ${error.message}`,
        error.stack,
      );
    }
  }

  async notificarProcesoCreado(
    clienteId: string,
    procesoId: string,
  ): Promise<void> {
    try {
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/proceso-creado`;
      await firstValueFrom(
        this.httpService.post(
          url,
          this.withTenantPayload({
            clienteId,
            procesoId,
            timestamp: new Date().toISOString(),
          }),
          { headers: { 'x-api-key': apiKey } },
        ),
      );
      this.logger.log(`✅ Notificado proceso creado para cliente ${clienteId}`);
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando proceso creado: ${error.message}`,
        error.stack,
      );
    }
  }

  async notificarCambioIntervencion(
    clienteId: string,
    intervenida: boolean,
  ): Promise<void> {
    try {
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/cambio-intervencion`;
      await firstValueFrom(
        this.httpService.post(
          url,
          this.withTenantPayload({
            clienteId,
            intervenida,
            timestamp: new Date().toISOString(),
          }),
          { headers: { 'x-api-key': apiKey } },
        ),
      );
      this.logger.log(
        `✅ Notificado cambio intervención para cliente ${clienteId} → ${intervenida ? 'SI' : 'NO'}`,
      );
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando cambio intervención: ${error.message}`,
        error.stack,
      );
    }
  }

  async notificarProcesoCerrado(
    clienteId: string,
    procesoId: string,
  ): Promise<void> {
    try {
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/proceso-cerrado`;
      await firstValueFrom(
        this.httpService.post(
          url,
          this.withTenantPayload({
            clienteId,
            procesoId,
            timestamp: new Date().toISOString(),
          }),
          { headers: { 'x-api-key': apiKey } },
        ),
      );
      this.logger.log(
        `✅ Notificado proceso cerrado para cliente ${clienteId}`,
      );
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando proceso cerrado: ${error.message}`,
        error.stack,
      );
    }
  }

  async notificarMetaInboxMessageNew(
    payload: Omit<NotifyMetaInboxMessageNew, 'tenantId'>,
  ): Promise<void> {
    try {
      this.logMetaInboxDebug('message-new', payload);
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/meta-inbox/message-new`;
      await firstValueFrom(
        this.httpService.post(url, this.withTenantPayload(payload), {
          headers: { 'x-api-key': apiKey },
        }),
      );
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando meta inbox message: ${error.message}`,
        error.stack,
      );
    }
  }

  async notificarMetaInboxThreadUpsert(
    payload: Omit<NotifyMetaInboxThreadUpsert, 'tenantId'>,
  ): Promise<void> {
    try {
      this.logMetaInboxDebug('thread-upsert', payload);
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/meta-inbox/thread-upsert`;
      await firstValueFrom(
        this.httpService.post(url, this.withTenantPayload(payload), {
          headers: { 'x-api-key': apiKey },
        }),
      );
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando meta inbox thread: ${error.message}`,
        error.stack,
      );
    }
  }

  async notificarRefrescarClientes(data: { clienteId: string }): Promise<void> {
    try {
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/refrescar-clientes`;
      await firstValueFrom(
        this.httpService.post(url, this.withTenantPayload(data), {
          headers: { 'x-api-key': apiKey },
        }),
      );
      this.logger.log(
        `✅ Notificación refrescar clientes enviada para clienteId: ${data.clienteId}`,
      );
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando refrescar clientes: ${error.message}`,
        error.stack,
      );
    }
  }

  async notificarFcaMqttStatus(
    payload: Omit<NotifyFcaMqttStatus, 'tenantId' | 'timestamp'>,
  ): Promise<void> {
    try {
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/fca/mqtt-status`;
      await firstValueFrom(
        this.httpService.post(
          url,
          this.withTenantPayload({
            ...payload,
            timestamp: new Date().toISOString(),
          }),
          { headers: { 'x-api-key': apiKey } },
        ),
      );
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando FCA MQTT status: ${error.message}`,
        error.stack,
      );
    }
  }

  async notificarGlobito(
    payload: Omit<NotifyGlobito, 'tenantId'>,
  ): Promise<void> {
    try {
      const apiKey = await this.getApiKey();
      const url = `${this.baseUrl}/notify/globito`;
      await firstValueFrom(
        this.httpService.post(url, this.withTenantPayload(payload), {
          headers: { 'x-api-key': apiKey },
        }),
      );
    } catch (error: any) {
      this.logger.error(
        `❌ Error notificando globito: ${error.message}`,
        error.stack,
      );
    }
  }
}
