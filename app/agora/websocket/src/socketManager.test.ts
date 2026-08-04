import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Server, Socket } from 'socket.io';
import { buildTenantDashboardRoom, buildTenantUserRoom } from './roomNames.js';

vi.mock('./fcaStatusSnapshot.js', () => ({
  fetchFcaMqttStatusSnapshot: vi.fn(),
}));

import { fetchFcaMqttStatusSnapshot } from './fcaStatusSnapshot.js';
import {
  getEstadoBot,
  setEstadoBot,
  handleSocketConnection,
} from './socketManager.js';

function makeMockSocket(decoded?: Record<string, unknown>): Partial<Socket> {
  return {
    handshake: { auth: {} } as any,
    data: decoded ? { decoded } : {},
    emit: vi.fn(),
    on: vi.fn(),
    join: vi.fn(),
    disconnect: vi.fn(),
    id: 'test-socket-1',
  };
}

function makeMockIO(): Partial<Server> {
  return {
    to: vi.fn(() => ({ emit: vi.fn() })) as any,
    emit: vi.fn(),
  };
}

describe('socketManager', () => {
  describe('getEstadoBot / setEstadoBot', () => {
    it('getEstadoBot retorna false por defecto', () => {
      expect(getEstadoBot()).toBe(false);
    });

    it('setEstadoBot(true) cambia el estado', () => {
      setEstadoBot(true);
      expect(getEstadoBot()).toBe(true);
    });

    it('setEstadoBot(false) vuelve a false', () => {
      setEstadoBot(true);
      setEstadoBot(false);
      expect(getEstadoBot()).toBe(false);
    });
  });

  describe('handleSocketConnection', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('desconecta socket si socket.data.decoded está ausente (safety net)', async () => {
      const socket = makeMockSocket(); // no decoded
      const io = makeMockIO();

      await handleSocketConnection(socket as any as Socket, io as any as Server);

      expect(socket.emit).toHaveBeenCalledWith('error', 'Token no enviado');
      expect(socket.disconnect).toHaveBeenCalled();
    });

    it('une usuario humano a rooms de tenant al autenticarse', async () => {
      const socket = makeMockSocket({ id: 7, rol: 'admin', tenant_id: 'tenant-a' });
      const io = makeMockIO();
      vi.mocked(fetchFcaMqttStatusSnapshot).mockResolvedValue([]);

      await handleSocketConnection(socket as any as Socket, io as any as Server);

      expect(socket.join).toHaveBeenCalledWith(buildTenantDashboardRoom('tenant-a'));
      expect(socket.join).toHaveBeenCalledWith(buildTenantUserRoom('tenant-a', 7));
      expect(socket.emit).toHaveBeenCalledWith(
        'conexion_autorizada',
        expect.objectContaining({
          usuario_id: 7,
          tenantId: 'tenant-a',
          dashboardRoom: buildTenantDashboardRoom('tenant-a'),
          userRoom: buildTenantUserRoom('tenant-a', 7),
        }),
      );
    });

    it('empuja el snapshot de estado MQTT de FCA al socket recién conectado', async () => {
      const socket = makeMockSocket({ id: 7, rol: 'admin', tenant_id: 'tenant-a' });
      const io = makeMockIO();
      vi.mocked(fetchFcaMqttStatusSnapshot).mockResolvedValue([
        {
          sessionKey: 'perfil-2',
          mqtt_connected: true,
          event: 'connected',
          fb_user_id: 'u1',
          fb_user_name: 'User',
          updated_at: '2026-07-07T18:40:08.604Z',
        },
      ]);

      await handleSocketConnection(socket as any as Socket, io as any as Server);
      // fetchFcaMqttStatusSnapshot se dispara sin esperar (fire-and-forget)
      await new Promise((resolve) => setImmediate(resolve));

      expect(socket.emit).toHaveBeenCalledWith(
        'fcaMqttStatus',
        expect.objectContaining({ sessionKey: 'perfil-2', mqtt_connected: true }),
      );
    });
  });
});
