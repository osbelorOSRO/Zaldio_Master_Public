// src/infrastructure/backend-api.client.ts

import axios from 'axios';
import FormData from 'form-data';
import { env } from '../config/env.js';
import { resolveTenantBackendUrl } from './config/tenant-backend-routing.repository.js';
import type { BaileysIngressEnvelope } from '@agora/contracts/wa-backend';
import { getRequestId } from '../shared/request-context.js';

const MEDIA_BASE_URL = env.mediaBaseUrl;

export class BackendApiClient {
  private resolveApiBackendUrl(tenantId?: string | null): string {
    return resolveTenantBackendUrl(tenantId);
  }

  // ==========================
  // MEDIA
  // ==========================

  async guardarMedia(
    buffer: Buffer,
    filename: string,
    actorId: string,
    tipo: string,
    tipo_id: string,
    tenantId?: string | null,
  ): Promise<string> {
    const apiBackendUrl = this.resolveApiBackendUrl(tenantId);

    const form = new FormData();
    form.append('archivo', buffer, filename);
    form.append('actorId', actorId);
    form.append('tipo', tipo);
    form.append('tipo_id', tipo_id);

    const response = await axios.post(`${apiBackendUrl}/media/guardar`, form, {
      headers: {
        ...form.getHeaders(),
        'x-internal-token': env.baileysInternalToken,
        ...(getRequestId() ? { 'X-Request-Id': getRequestId() } : {}),
      },
      timeout: env.proxyTimeoutMs,
      maxContentLength: 50 * 1024 * 1024,
      maxBodyLength: 50 * 1024 * 1024,
    });

    // url es la URL completa retornada por MinIO; ruta es legacy disco local
    if (response.data?.url) return response.data.url as string;
    const savedPath = response.data?.ruta || `/uploads/${filename}`;
    return `${MEDIA_BASE_URL}${savedPath}`;
  }

  async enviarEventoBaileys(envelope: BaileysIngressEnvelope, tenantId?: string | null): Promise<void> {
    const apiBackendUrl = this.resolveApiBackendUrl(tenantId);
    await axios.post(`${apiBackendUrl}/internal/baileys/events`, envelope, {
      headers: {
        'Content-Type': 'application/json',
        'x-internal-token': env.baileysInternalToken,
        ...(getRequestId() ? { 'X-Request-Id': getRequestId() } : {}),
      },
      timeout: env.proxyTimeoutMs,
    });
  }
}
export const backendApiClient = new BackendApiClient();
