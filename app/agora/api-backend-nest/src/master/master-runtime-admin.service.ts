import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { TenantView } from './master.types';

type WaSessionRecord = {
  sessionId: string;
  tenantId?: string | null;
  authFolder?: string;
  backendUrl?: string | null;
  started?: boolean;
  phase?: string;
  isDefault?: boolean;
  health?: Record<string, unknown>;
};

type TenantSessionCommand = 'start' | 'restart' | 'logout';

@Injectable()
export class MasterRuntimeAdminService {
  private readonly logger = new Logger(MasterRuntimeAdminService.name);
  private readonly waBackendAdminUrl?: string;
  private readonly baileysInternalToken?: string;
  private readonly timeoutMs: number;

  constructor(private readonly config: ConfigService) {
    this.waBackendAdminUrl = this.trimUrl(
      this.config.get<string>('WA_BACKEND_ADMIN_URL'),
    );
    this.baileysInternalToken = this.config.get<string>(
      'BAILEYS_INTERNAL_TOKEN',
    );
    this.timeoutMs = Number(
      this.config.get<number>('MASTER_HTTP_TIMEOUT_MS') ?? 10000,
    );
  }

  isWaAdminConfigured(): boolean {
    return Boolean(this.waBackendAdminUrl && this.baileysInternalToken);
  }

  async syncTenantBackendRoute(
    tenantId: string,
    backendUrl?: string | null,
  ): Promise<void> {
    if (!tenantId || !backendUrl || !this.isWaAdminConfigured()) return;

    try {
      await this.waRequest(`/tenant-backends/${encodeURIComponent(tenantId)}`, {
        method: 'PUT',
        body: { backendUrl },
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo sincronizar routing tenant=${tenantId} hacia wa-backend: ${
          (error as Error)?.message || 'error'
        }`,
      );
    }
  }

  async listTenantSessions(tenantId: string): Promise<WaSessionRecord[]> {
    if (!this.isWaAdminConfigured()) return [];
    const data = await this.waRequest<{ items?: WaSessionRecord[] }>(
      '/sessions',
    );
    return (data.items || []).filter((item) => item.tenantId === tenantId);
  }

  async createTenantSession(
    tenant: TenantView,
    input: {
      sessionId: string;
      authFolder?: string;
      start?: boolean;
    },
  ): Promise<WaSessionRecord | null> {
    if (!this.isWaAdminConfigured()) return null;
    await this.syncTenantBackendRoute(tenant.id, tenant.backendUrl);
    return this.waRequest<WaSessionRecord>('/sessions', {
      method: 'POST',
      body: {
        sessionId: input.sessionId,
        tenantId: tenant.id,
        authFolder: input.authFolder,
        start: input.start !== false,
        backendUrl: tenant.backendUrl,
      },
    });
  }

  runTenantSessionCommand(
    sessionId: string,
    command: TenantSessionCommand,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isWaAdminConfigured()) return Promise.resolve(null);
    return this.waRequest<Record<string, unknown>>(
      `/sessions/${encodeURIComponent(sessionId)}/${command}`,
      { method: 'POST', body: {} },
    );
  }

  deleteTenantSession(
    sessionId: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isWaAdminConfigured()) return Promise.resolve(null);
    return this.waRequest<Record<string, unknown>>(
      `/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    );
  }

  async getTenantStatus(tenant: TenantView): Promise<{
    backend: {
      configured: boolean;
      apiOk: boolean | null;
      dbOk: boolean | null;
    };
    waBackend: { configured: boolean; sessions: WaSessionRecord[] };
  }> {
    const backend = {
      configured: Boolean(tenant.backendUrl),
      apiOk: null as boolean | null,
      dbOk: null as boolean | null,
    };

    if (tenant.backendUrl) {
      backend.apiOk = await this.probeHealth(`${tenant.backendUrl}/ping`);
      backend.dbOk = await this.probeHealth(`${tenant.backendUrl}/ping/db`);
    }

    const sessions = await this.listTenantSessions(tenant.id);

    return {
      backend,
      waBackend: {
        configured: this.isWaAdminConfigured(),
        sessions,
      },
    };
  }

  private async probeHealth(url: string): Promise<boolean | null> {
    try {
      const response = await this.fetchWithTimeout(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  private async waRequest<T>(
    path: string,
    options?: {
      method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
      body?: Record<string, unknown>;
    },
  ): Promise<T> {
    if (!this.waBackendAdminUrl || !this.baileysInternalToken) {
      throw new Error('wa_backend_admin_not_configured');
    }

    const response = await this.fetchWithTimeout(
      `${this.waBackendAdminUrl}${path}`,
      {
        method: options?.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-token': this.baileysInternalToken,
        },
        body: options?.body ? JSON.stringify(options.body) : undefined,
      },
    );

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`wa_request_failed:${response.status}:${text}`);
    }

    return (await response.json()) as T;
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  private trimUrl(value?: string | null): string | undefined {
    if (!value) return undefined;
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    return trimmed.replace(/\/+$/, '');
  }
}
