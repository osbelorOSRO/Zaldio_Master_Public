import type { Response } from 'express';

export const PANEL_AUTH_COOKIE_NAME = 'agora_panel_token';
export const PANEL_AUTH_COOKIE_MAX_AGE_MS = 12 * 60 * 60 * 1000;

// Header estático que el frontend debe mandar en mutaciones autenticadas por
// cookie. La cookie es SameSite=Lax (ya bloquea POST cross-site desde forms);
// este header es una segunda barrera barata: un atacante cross-origin no
// puede adjuntarlo sin pasar el preflight de CORS (origin allowlist cerrado).
export const PANEL_CSRF_HEADER = 'x-agora-client';
export const PANEL_CSRF_HEADER_VALUE = 'panel';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function requiresCsrfHeader(method: string | undefined): boolean {
  return !!method && MUTATING_METHODS.has(method.toUpperCase());
}

export function readPanelAuthCookie(cookieHeader: unknown): string | null {
  if (typeof cookieHeader !== 'string' || !cookieHeader.trim()) return null;

  for (const part of cookieHeader.split(';')) {
    const [rawName, ...rawValue] = part.trim().split('=');
    if (rawName !== PANEL_AUTH_COOKIE_NAME) continue;
    const value = rawValue.join('=');
    if (!value) return null;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  return null;
}

export function setPanelAuthCookie(
  res: Response,
  token: string,
  nodeEnv: string | undefined,
  cookieDomain?: string,
): void {
  res.cookie(PANEL_AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: nodeEnv !== 'development',
    sameSite: 'lax',
    path: '/',
    maxAge: PANEL_AUTH_COOKIE_MAX_AGE_MS,
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  });
}

export function clearPanelAuthCookie(
  res: Response,
  cookieDomain?: string,
): void {
  res.clearCookie(PANEL_AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  });
}
