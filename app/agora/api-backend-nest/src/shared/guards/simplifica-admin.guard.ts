import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getRuntimeSecret } from '../runtime-secrets';
import { tokensMatch } from './token-compare.util';

/**
 * Permisos mínimos sobre las acciones administrativas de SIMPLIFICA
 * (TASK-069): publicar/revertir un artefacto de configuración y migrar un
 * hilo puntual. Estas rutas NO deben quedar al alcance de cualquier portador
 * del token de servicio conversacional (`SIMPLIFICA_SECRET_TOKEN`), que el
 * Orquestador y RAG usan en cada turno — un token filtrado en ese plano no
 * debe poder republicar configuración global ni migrar hilos.
 *
 * Exige un segundo secreto dedicado (`SIMPLIFICA_ADMIN_TOKEN`) en la cabecera
 * `x-simplifica-admin-token`, ADEMÁS del bearer conversacional que ya valida
 * `SimplificaAuthGuard` a nivel de clase. Fail-closed: si no hay
 * `SIMPLIFICA_ADMIN_TOKEN` configurado, las rutas admin quedan cerradas (son
 * acciones manuales y esporádicas, no tráfico del bot).
 *
 * Control aditivo mientras no exista identidad de llamador basada en JWT (gap
 * documentado en TASK-055..059): cuando el panel/admin invoque estas rutas con
 * JWT de usuario, este guard se reemplaza por un chequeo de permiso real y
 * `performedBy` deja de viajar en el body.
 */
@Injectable()
export class SimplificaAdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string> }>();
    const provided = request.headers['x-simplifica-admin-token'];

    const expected =
      this.config.get<string>('SIMPLIFICA_ADMIN_TOKEN') ||
      (await getRuntimeSecret('SIMPLIFICA_ADMIN_TOKEN').catch(() => undefined));

    if (!expected || !tokensMatch(provided, expected)) {
      throw new UnauthorizedException('Acción administrativa no autorizada');
    }
    return true;
  }
}
