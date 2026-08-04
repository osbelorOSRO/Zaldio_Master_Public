import { HttpException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  TenantUserView,
  MasterPreregistrarUsuario,
  MasterUpdateUsuario,
} from '@agora/contracts/master';

@Injectable()
export class MasterTenantUsersService {
  private readonly logger = new Logger(MasterTenantUsersService.name);
  private readonly internalToken: string;
  private readonly timeoutMs: number;

  constructor(private readonly config: ConfigService) {
    this.internalToken = this.config.getOrThrow<string>(
      'BAILEYS_INTERNAL_TOKEN',
    );
    this.timeoutMs = Number(this.config.get('MASTER_HTTP_TIMEOUT_MS') ?? 10000);
  }

  async listUsers(backendUrl: string): Promise<TenantUserView[]> {
    const res = await this.tenantRequest<{ data: TenantUserView[] }>(
      backendUrl,
      '/internal/master/usuarios',
    );
    return res.data ?? [];
  }

  preregistrar(backendUrl: string, username: string, rolId: number) {
    const body: MasterPreregistrarUsuario = { username, rolId };
    return this.tenantRequest(backendUrl, '/internal/master/usuarios', {
      method: 'POST',
      body,
    });
  }

  updateUser(backendUrl: string, userId: number, fields: MasterUpdateUsuario) {
    return this.tenantRequest(
      backendUrl,
      `/internal/master/usuarios/${userId}`,
      { method: 'PATCH', body: fields },
    );
  }

  resetPassword(backendUrl: string, userId: number) {
    return this.tenantRequest(
      backendUrl,
      `/internal/master/usuarios/${userId}/reset-password`,
      { method: 'POST' },
    );
  }

  reset2FA(backendUrl: string, userId: number) {
    return this.tenantRequest(
      backendUrl,
      `/internal/master/usuarios/${userId}/reset-2fa`,
      { method: 'POST' },
    );
  }

  desbloquear(backendUrl: string, userId: number) {
    return this.tenantRequest(
      backendUrl,
      `/internal/master/usuarios/${userId}/desbloquear`,
      { method: 'POST' },
    );
  }

  regenerarInvitacion(backendUrl: string, userId: number) {
    return this.tenantRequest(
      backendUrl,
      `/internal/master/usuarios/${userId}/regenerar-invitacion`,
      { method: 'POST' },
    );
  }

  private async tenantRequest<T>(
    backendUrl: string,
    path: string,
    options?: {
      method?: 'GET' | 'POST' | 'PATCH';
      body?: Record<string, unknown>;
    },
  ): Promise<T> {
    const url = `${backendUrl.replace(/\/+$/, '')}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method: options?.method ?? 'GET',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-token': this.internalToken,
        },
        body: options?.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        let message = 'Error en el backend del tenant';
        try {
          const json = (await response.json()) as { message?: string };
          if (json.message) message = json.message;
        } catch {
          // ignore parse error
        }
        throw new HttpException(message, response.status);
      }

      return (await response.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }
}
