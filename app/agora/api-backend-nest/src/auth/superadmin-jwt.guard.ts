import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { assertPayloadTenantScope } from './tenant-scope';
import {
  PANEL_CSRF_HEADER,
  PANEL_CSRF_HEADER_VALUE,
  readPanelAuthCookie,
  requiresCsrfHeader,
} from './panel-auth-cookie';

@Injectable()
export class SuperadminJwtGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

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
    assertPayloadTenantScope(payload);

    if (payload?.rol !== 'superadmin') {
      throw new ForbiddenException('Acceso restringido a superadmin');
    }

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
