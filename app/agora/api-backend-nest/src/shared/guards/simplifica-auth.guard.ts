import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getOptionalRuntimeSecret, getRuntimeSecret } from '../runtime-secrets';
import { tokensMatch } from './token-compare.util';

/**
 * Autenticación servicio-a-servicio SIMPLIFICA (Orquestador/RAG) →
 * api-backend-nest en todas las rutas `/simplifica/*` (TASK-060).
 *
 * Rotación sin downtime (TASK-061): durante una rotación activa se aceptan
 * hasta DOS secretos simultáneos — el vigente (`SIMPLIFICA_SECRET_TOKEN`) y el
 * siguiente (`SIMPLIFICA_SECRET_TOKEN_NEXT`). Procedimiento de rotación:
 *   1. Publicar `SIMPLIFICA_SECRET_TOKEN_NEXT` con el token nuevo, activar
 *      `SIMPLIFICA_SECRET_TOKEN_ROTATION_ENABLED=true` y desplegar (ambos
 *      válidos a la vez, cero ventana de rechazo).
 *   2. Migrar Orquestador y RAG al token nuevo.
 *   3. Promover: mover el valor nuevo a `SIMPLIFICA_SECRET_TOKEN`, vaciar
 *      `SIMPLIFICA_SECRET_TOKEN_NEXT`, desactivar la bandera y redeploy. El
 *      token viejo queda revocado.
 *
 * La comparación es en tiempo constante (`tokensMatch`) para no filtrar el
 * secreto por temporización.
 */
@Injectable()
export class SimplificaAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string> }>();
    const provided = request.headers['authorization']?.replace('Bearer ', '');

    if (!provided) {
      throw new UnauthorizedException('Token inválido');
    }

    const accepted = await this.resolveAcceptedTokens();
    const ok = accepted.some((token) => tokensMatch(provided, token));
    if (!ok) {
      throw new UnauthorizedException('Token inválido');
    }
    return true;
  }

  private async resolveAcceptedTokens(): Promise<string[]> {
    const integrationPath = this.config
      .get<string>('SIMPLIFICA_VAULT_INTEGRATION_PATH')
      ?.trim();
    const resolve = (key: string) =>
      getRuntimeSecret(
        key,
        integrationPath ? { path: integrationPath } : undefined,
      ).catch(() => undefined);
    const resolveOptional = (key: string) =>
      getOptionalRuntimeSecret(
        key,
        integrationPath ? { path: integrationPath } : undefined,
      ).catch(() => undefined);
    const primary =
      this.config.get<string>('SIMPLIFICA_SECRET_TOKEN') ||
      (await resolve('SIMPLIFICA_SECRET_TOKEN'));
    const nextFromEnv = this.config
      .get<string>('SIMPLIFICA_SECRET_TOKEN_NEXT')
      ?.trim();
    const next =
      nextFromEnv ||
      (this.isRotationEnabled()
        ? await resolveOptional('SIMPLIFICA_SECRET_TOKEN_NEXT')
        : undefined);
    return [primary, next].filter(
      (token): token is string => typeof token === 'string' && token.length > 0,
    );
  }

  private isRotationEnabled(): boolean {
    const value = this.config
      .get<string>('SIMPLIFICA_SECRET_TOKEN_ROTATION_ENABLED')
      ?.trim()
      .toLowerCase();
    return value === 'true' || value === '1' || value === 'yes';
  }
}
