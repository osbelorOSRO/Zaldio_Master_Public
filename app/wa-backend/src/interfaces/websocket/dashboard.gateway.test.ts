import { describe, it, expect } from 'vitest';
import { canOperateBot, resolveDashboardToken } from './dashboard.gateway.js';

describe('resolveDashboardToken', () => {
  it('prioriza auth.token sobre la cookie', () => {
    const token = resolveDashboardToken({
      auth: { token: 'auth-token' },
      headers: { cookie: 'agora_panel_token=cookie-token' },
    });
    expect(token).toBe('auth-token');
  });

  it('cae a la cookie si no hay auth.token', () => {
    const token = resolveDashboardToken({
      headers: { cookie: 'agora_panel_token=cookie-token' },
    });
    expect(token).toBe('cookie-token');
  });

  it('ignora auth.token vacío y usa la cookie', () => {
    const token = resolveDashboardToken({
      auth: { token: '' },
      headers: { cookie: 'agora_panel_token=cookie-token' },
    });
    expect(token).toBe('cookie-token');
  });

  it('devuelve null si no hay ni auth.token ni cookie', () => {
    const token = resolveDashboardToken({});
    expect(token).toBeNull();
  });
});

describe('canOperateBot', () => {
  it('acepta el permiso tenant integraciones', () => {
    expect(canOperateBot(['integraciones'])).toBe(true);
  });

  it('acepta el permiso legacy control_bot', () => {
    expect(canOperateBot(['control_bot'])).toBe(true);
  });

  it('normaliza mayúsculas y espacios', () => {
    expect(canOperateBot([' INTEGRACIONES '])).toBe(true);
  });

  it('rechaza cuando no hay permisos operativos', () => {
    expect(canOperateBot(['operacion_comercial'])).toBe(false);
    expect(canOperateBot([])).toBe(false);
    expect(canOperateBot(undefined)).toBe(false);
  });
});
