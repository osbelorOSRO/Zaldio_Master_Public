import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { MasterAuthService } from './master-auth.service';
import {
  PANEL_CSRF_HEADER,
  PANEL_CSRF_HEADER_VALUE,
  readPanelAuthCookie,
  requiresCsrfHeader,
} from '../auth/panel-auth-cookie';

/**
 * Fork de PanelJwtAuthGuard para master. No valida tenant_id en el payload
 * (master no tiene tenant_id — no es un tenant), a diferencia del guard
 * de tenant.
 */
@Injectable()
export class MasterPanelJwtAuthGuard implements CanActivate {
  constructor(private readonly authService: MasterAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const { token, fromCookie } = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException('Token malformado');
    }

    if (fromCookie && requiresCsrfHeader(request.method)) {
      if (request.headers[PANEL_CSRF_HEADER] !== PANEL_CSRF_HEADER_VALUE) {
        throw new ForbiddenException('Falta header CSRF');
      }
    }

    const payload = await this.authService.verificarToken(token);
    request.userPayload = payload;

    return true;
  }

  private extractToken(request: Request): {
    token: string | null;
    fromCookie: boolean;
  } {
    const authHeader = request.headers.authorization;
    if (authHeader) {
      const [scheme, token] = authHeader.split(' ');
      if (scheme !== 'Bearer' || !token)
        return { token: null, fromCookie: false };
      return { token, fromCookie: false };
    }

    return {
      token: readPanelAuthCookie(request.headers.cookie),
      fromCookie: true,
    };
  }
}
