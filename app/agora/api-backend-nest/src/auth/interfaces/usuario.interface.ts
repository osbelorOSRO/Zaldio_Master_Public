export interface UsuarioJWT {
  id: number;
  username: string;
  nombre: string;
  apellido: string;
  email: string;
  rol: string;
  permisos: string[];
  tenant_id?: string;
  sub?: string;
  features?: Record<string, boolean>;
  jti?: string;
  iat?: number;
  exp?: number;
}

declare module 'express' {
  export interface Request {
    user?: UsuarioJWT;
    userPayload?: UsuarioJWT;
    botPayload?: UsuarioJWT;
  }
}
