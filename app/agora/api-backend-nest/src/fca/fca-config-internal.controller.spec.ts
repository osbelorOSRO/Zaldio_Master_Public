import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { FcaConfigInternalController } from './fca-config-internal.controller';
import { FcaConfigService } from '../fca-config/fca-config.service';
import { WEBSOCKET_NOTIFIER_GATEWAY } from '../websocket-notifier/interfaces/websocket-notifier-gateway.interface';

const INTERNAL_TOKEN = 'test-fca-internal-token';

const mockFcaConfig = {
  getSecret: jest.fn(),
  get: jest.fn(),
  listEnabledInternal: jest.fn(),
  updateStatusFields: jest.fn(),
  setMqttStatus: jest.fn(),
  listAllMqttStatuses: jest.fn(),
};
const mockWs = { notificarFcaMqttStatus: jest.fn() };

async function buildApp(): Promise<INestApplication> {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [FcaConfigInternalController],
    providers: [
      { provide: FcaConfigService, useValue: mockFcaConfig },
      { provide: WEBSOCKET_NOTIFIER_GATEWAY, useValue: mockWs },
      { provide: ConfigService, useValue: { get: () => INTERNAL_TOKEN } },
    ],
  }).compile();

  const app = module.createNestApplication();
  await app.init();
  return app;
}

describe('FcaConfigInternalController', () => {
  let app: INestApplication;

  beforeAll(() => {
    process.env.FCA_INTERNAL_TOKEN = INTERNAL_TOKEN;
  });
  afterAll(() => {
    delete process.env.FCA_INTERNAL_TOKEN;
  });
  beforeEach(async () => {
    jest.clearAllMocks();
    app = await buildApp();
  });
  afterEach(() => app?.close());

  describe('GET /internal/fca/config', () => {
    it('devuelve 200 con app_state + flags de la sesión default y token correcto', async () => {
      mockFcaConfig.getSecret.mockResolvedValue('state-blob');
      mockFcaConfig.get.mockResolvedValue({ enabled: true });
      const res = await request(app.getHttpServer())
        .get('/internal/fca/config')
        .set('x-internal-token', INTERNAL_TOKEN)
        .expect(200);
      expect(mockFcaConfig.getSecret).toHaveBeenCalledWith(
        'default',
        'app_state',
      );
      expect(mockFcaConfig.get).toHaveBeenCalledWith('default');
      expect(res.body).toEqual({
        app_state: 'state-blob',
        enabled: 'true',
        fb_backend_url: null,
      });
    });

    it('devuelve 403 sin token interno', async () => {
      await request(app.getHttpServer())
        .get('/internal/fca/config')
        .expect(403);
      expect(mockFcaConfig.get).not.toHaveBeenCalled();
    });
  });

  describe('GET /internal/fca/sessions', () => {
    it('devuelve 200 con la lista de sesiones habilitadas', async () => {
      mockFcaConfig.listEnabledInternal.mockResolvedValue([
        {
          session_key: 'default',
          display_name: 'Sesión por defecto',
          enabled: true,
          app_state: 'state-blob',
        },
        {
          session_key: 'perfil-2',
          display_name: null,
          enabled: true,
          app_state: 'state-blob-2',
        },
      ]);
      const res = await request(app.getHttpServer())
        .get('/internal/fca/sessions')
        .set('x-internal-token', INTERNAL_TOKEN)
        .expect(200);
      expect(res.body).toEqual([
        {
          sessionKey: 'default',
          displayName: 'Sesión por defecto',
          enabled: true,
          appState: 'state-blob',
        },
        {
          sessionKey: 'perfil-2',
          displayName: null,
          enabled: true,
          appState: 'state-blob-2',
        },
      ]);
    });

    it('devuelve 403 sin token interno', async () => {
      await request(app.getHttpServer())
        .get('/internal/fca/sessions')
        .expect(403);
      expect(mockFcaConfig.listEnabledInternal).not.toHaveBeenCalled();
    });
  });

  describe('GET /internal/fca/mqtt-statuses', () => {
    it('devuelve 200 con el snapshot de estados conocidos', async () => {
      mockFcaConfig.listAllMqttStatuses.mockReturnValue([
        {
          sessionKey: 'perfil-2',
          mqtt_connected: true,
          event: 'connected',
          fb_user_id: 'u1',
          fb_user_name: 'User',
          updated_at: '2026-07-07T18:40:08.604Z',
        },
      ]);
      const res = await request(app.getHttpServer())
        .get('/internal/fca/mqtt-statuses')
        .set('x-internal-token', INTERNAL_TOKEN)
        .expect(200);
      expect(res.body).toEqual([
        {
          sessionKey: 'perfil-2',
          mqtt_connected: true,
          event: 'connected',
          fb_user_id: 'u1',
          fb_user_name: 'User',
          updated_at: '2026-07-07T18:40:08.604Z',
        },
      ]);
    });

    it('devuelve 403 sin token interno', async () => {
      await request(app.getHttpServer())
        .get('/internal/fca/mqtt-statuses')
        .expect(403);
      expect(mockFcaConfig.listAllMqttStatuses).not.toHaveBeenCalled();
    });
  });

  describe('POST /internal/fca/status', () => {
    it('devuelve 200 y actualiza campos de estado de la sesión default sin sessionKey', async () => {
      const res = await request(app.getHttpServer())
        .post('/internal/fca/status')
        .set('x-internal-token', INTERNAL_TOKEN)
        .send({ fb_user_id: 'u1', fb_user_name: 'User' })
        .expect(200);
      expect(res.body).toEqual({ ok: true });
      expect(mockFcaConfig.updateStatusFields).toHaveBeenCalledWith('default', {
        fb_user_id: 'u1',
        fb_user_name: 'User',
      });
      expect(mockFcaConfig.setMqttStatus).not.toHaveBeenCalled();
      expect(mockWs.notificarFcaMqttStatus).not.toHaveBeenCalled();
    });

    it('propaga estado MQTT al websocket cuando hay mqtt_event, con sessionKey explícito', async () => {
      await request(app.getHttpServer())
        .post('/internal/fca/status')
        .set('x-internal-token', INTERNAL_TOKEN)
        .send({
          sessionKey: 'perfil-2',
          mqtt_connected: true,
          mqtt_event: 'connected',
          fb_user_id: 'u1',
        })
        .expect(200);
      expect(mockFcaConfig.updateStatusFields).toHaveBeenCalledWith(
        'perfil-2',
        expect.objectContaining({ fb_user_id: 'u1' }),
      );
      expect(mockFcaConfig.setMqttStatus).toHaveBeenCalledWith(
        'perfil-2',
        expect.objectContaining({ mqtt_connected: true, event: 'connected' }),
      );
      expect(mockWs.notificarFcaMqttStatus).toHaveBeenCalledWith(
        expect.objectContaining({ mqtt_connected: true, event: 'connected' }),
      );
    });

    it('devuelve 403 sin token interno', async () => {
      await request(app.getHttpServer())
        .post('/internal/fca/status')
        .send({ fb_user_id: 'u1' })
        .expect(403);
      expect(mockFcaConfig.updateStatusFields).not.toHaveBeenCalled();
    });
  });
});
