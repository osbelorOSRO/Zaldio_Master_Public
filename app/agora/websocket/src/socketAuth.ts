import { randomUUID } from 'node:crypto';
import { Socket } from 'socket.io';
import { verifyTokenHuman } from './tokenVerifier.js';
import { readPanelAuthCookie } from './cookieAuth.js';

export interface DecodedToken {
  id: number | string;
  username?: string;
  rol?: string;
  tenant_id?: string;
  [key: string]: unknown;
}

export function resolveHandshakeToken(handshake: {
  auth?: { token?: string };
  headers?: { cookie?: string };
}): string | null {
  const authToken = handshake.auth?.token;
  if (authToken) return authToken;
  return readPanelAuthCookie(handshake.headers?.cookie);
}

export async function socketAuthMiddleware(
  socket: Socket,
  next: (err?: Error) => void,
): Promise<void> {
  try {
    const token = resolveHandshakeToken(socket.handshake);
    const headerRequestId = socket.handshake.headers?.['x-request-id'];
    socket.data.requestId =
      typeof headerRequestId === 'string' && headerRequestId.trim()
        ? headerRequestId.trim()
        : randomUUID();
    if (!token) {
      return next(new Error('Token no enviado'));
    }
    const decoded = (await verifyTokenHuman(token)) as DecodedToken;
    socket.data.decoded = decoded;
    next();
  } catch {
    next(new Error('Token inválido'));
  }
}
