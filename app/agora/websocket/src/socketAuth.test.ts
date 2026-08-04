import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Socket } from 'socket.io';

vi.mock('./tokenVerifier.js', () => ({
  verifyTokenHuman: vi.fn(),
}));

import { verifyTokenHuman } from './tokenVerifier.js';
import { socketAuthMiddleware, resolveHandshakeToken } from './socketAuth.js';

function makeSocket(token?: string, cookie?: string): Partial<Socket> {
  return {
    handshake: { auth: token ? { token } : {}, headers: cookie ? { cookie } : {} } as any,
    data: {} as any,
  };
}

describe('socketAuthMiddleware', () => {
  beforeEach(() => vi.clearAllMocks());

  it('llama next(Error) si no hay token en handshake', async () => {
    const socket = makeSocket();
    const next = vi.fn();

    await socketAuthMiddleware(socket as Socket, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Token no enviado' }));
    expect(socket.data).toEqual(
      expect.objectContaining({ requestId: expect.any(String) }),
    );
  });

  it('llama next(Error) si verifyTokenHuman lanza', async () => {
    vi.mocked(verifyTokenHuman).mockRejectedValue(new Error('jwt malformed'));
    const socket = makeSocket('bad.token');
    const next = vi.fn();

    await socketAuthMiddleware(socket as Socket, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Token inválido' }));
  });

  it('almacena decoded en socket.data y llama next() sin error', async () => {
    const payload = { id: 42, rol: 'admin', tenant_id: 'tenant-x' };
    vi.mocked(verifyTokenHuman).mockResolvedValue(payload);
    const socket = makeSocket('valid.token.here');
    const next = vi.fn();

    await socketAuthMiddleware(socket as Socket, next);

    expect(next).toHaveBeenCalledWith();
    expect((socket.data as any).decoded).toEqual(payload);
  });

  it('llama next(Error) si el token es una cadena vacía', async () => {
    const socket = makeSocket('');
    const next = vi.fn();

    await socketAuthMiddleware(socket as Socket, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Token no enviado' }));
  });

  it('usa el token de la cookie cuando no hay handshake.auth.token', async () => {
    const payload = { id: 1, rol: 'admin', tenant_id: 'tenant-x' };
    vi.mocked(verifyTokenHuman).mockResolvedValue(payload);
    const socket = makeSocket(undefined, 'agora_panel_token=cookie-token');
    const next = vi.fn();

    await socketAuthMiddleware(socket as Socket, next);

    expect(verifyTokenHuman).toHaveBeenCalledWith('cookie-token');
    expect(next).toHaveBeenCalledWith();
  });
});

describe('resolveHandshakeToken', () => {
  it('prioriza auth.token sobre la cookie', () => {
    const token = resolveHandshakeToken({
      auth: { token: 'auth-token' },
      headers: { cookie: 'agora_panel_token=cookie-token' },
    });
    expect(token).toBe('auth-token');
  });

  it('cae a la cookie si no hay auth.token', () => {
    const token = resolveHandshakeToken({
      headers: { cookie: 'agora_panel_token=cookie-token' },
    });
    expect(token).toBe('cookie-token');
  });

  it('devuelve null si no hay ni auth.token ni cookie', () => {
    const token = resolveHandshakeToken({});
    expect(token).toBeNull();
  });
});
