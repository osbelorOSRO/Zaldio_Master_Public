export const PANEL_AUTH_COOKIE_NAME = 'agora_panel_token';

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
