import { beforeEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';

vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
  },
}));

// handle-go-event.usecase.ts (importado transitivamente por go-transport.gateway.ts)
// usa backend-api.client.ts, que llama axios.create() a nivel de módulo — el mock de
// arriba no lo provee, así que se mockea el módulo completo para no ejecutar el real.
vi.mock('../infrastructure/backend-api.client', () => ({
  postIncomingEvent: vi.fn(),
  postFcaStatus: vi.fn(),
}));

describe('GoTransportGateway', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.FCA_INTERNAL_TOKEN = 'test-token';
  });

  it('envia mensajes al transporte Go con sessionKey en el contrato', async () => {
    const { GoTransportGateway } = await import('./go-transport.gateway');
    vi.mocked(axios.post).mockResolvedValue({ data: { ok: true } });
    const gateway = new GoTransportGateway();

    const result = await gateway.sendMessage('perfil-2', 'thread-1', 'hola');

    expect(axios.post).toHaveBeenCalledWith(
      'http://fb-go:3100/send',
      { sessionKey: 'perfil-2', threadID: 'thread-1', message: 'hola' },
      expect.objectContaining({
        headers: expect.objectContaining({
          'x-internal-token': expect.any(String),
        }),
        timeout: 15000,
      }),
    );
    expect(result).toEqual({ ok: true });
  });

  it('connect() conecta el websocket directo, sin gatear por una sesión única', async () => {
    const { GoTransportGateway } = await import('./go-transport.gateway');
    const gateway = new GoTransportGateway();
    const connectSpy = vi.fn();
    (gateway as any).connectWebSocket = connectSpy;

    await gateway.connect();

    expect(connectSpy).toHaveBeenCalledOnce();
  });
});
