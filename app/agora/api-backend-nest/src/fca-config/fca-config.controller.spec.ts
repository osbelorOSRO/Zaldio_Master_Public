import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Reflector } from '@nestjs/core';
import { FcaConfigController } from './fca-config.controller';
import { FcaConfigService } from './fca-config.service';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards/require-permission.guard';

const guardWithPermisos = (permisos: string[]) => ({
  canActivate: (ctx: any) => {
    ctx.switchToHttp().getRequest().userPayload = {
      id: 1,
      rol: 'superadmin',
      permisos,
    };
    return true;
  },
});

const okGuard = guardWithPermisos(['integraciones']);
const sinPermisoGuard = guardWithPermisos([]);

const mockService = {
  get: jest.fn(),
  reveal: jest.fn(),
  getMqttStatus: jest.fn(),
  upsert: jest.fn(),
  list: jest.fn(),
  remove: jest.fn(),
};

async function buildApp(authGuard: object): Promise<INestApplication> {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [FcaConfigController],
    providers: [
      RequirePermissionGuard,
      Reflector,
      { provide: FcaConfigService, useValue: mockService },
    ],
  })
    .overrideGuard(PanelJwtAuthGuard)
    .useValue(authGuard)
    .compile();

  const app = module.createNestApplication();
  await app.init();
  return app;
}

describe('FcaConfigController', () => {
  let app: INestApplication;
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => app?.close());

  describe('GET /fca-config (sesión default)', () => {
    it('devuelve 200 con la config (envelope)', async () => {
      app = await buildApp(okGuard);
      mockService.get.mockResolvedValue({ enabled: true });
      const res = await request(app.getHttpServer())
        .get('/api/panel/facebook-settings')
        .expect(200);
      expect(res.body.data).toEqual({ enabled: true });
      expect(mockService.get).toHaveBeenCalledWith('default');
    });

    it('devuelve 403 sin permiso integraciones', async () => {
      app = await buildApp(sinPermisoGuard);
      await request(app.getHttpServer())
        .get('/api/panel/facebook-settings')
        .expect(403);
      expect(mockService.get).not.toHaveBeenCalled();
    });
  });

  describe('GET /fca-config/reveal/:field (sesión default)', () => {
    it('devuelve 200 con { value } del secreto revelado', async () => {
      app = await buildApp(okGuard);
      mockService.reveal.mockResolvedValue('valor-secreto');
      const res = await request(app.getHttpServer())
        .get('/api/panel/facebook-settings/reveal/app_state')
        .expect(200);
      expect(res.body.data).toEqual({ value: 'valor-secreto' });
      expect(mockService.reveal).toHaveBeenCalledWith('default', 'app_state');
    });
  });

  describe('GET /fca-config/mqtt-status (sesión default)', () => {
    it('devuelve 200 con fallback cuando no hay estado', async () => {
      app = await buildApp(okGuard);
      mockService.getMqttStatus.mockReturnValue(null);
      const res = await request(app.getHttpServer())
        .get('/api/panel/facebook-settings/mqtt-status')
        .expect(200);
      expect(res.body.data).toEqual({ mqtt_connected: null });
      expect(mockService.getMqttStatus).toHaveBeenCalledWith('default');
    });
  });

  describe('PATCH /fca-config (sesión default)', () => {
    it('devuelve 200 y hace upsert con el DTO', async () => {
      app = await buildApp(okGuard);
      mockService.upsert.mockResolvedValue({ enabled: false });
      const res = await request(app.getHttpServer())
        .patch('/api/panel/facebook-settings')
        .send({ enabled: 'false' })
        .expect(200);
      expect(res.body.data).toEqual({ enabled: false });
      expect(mockService.upsert).toHaveBeenCalledWith('default', {
        enabled: false,
      });
    });

    it('devuelve 400 ante propiedad no permitida (forbidNonWhitelisted)', async () => {
      app = await buildApp(okGuard);
      await request(app.getHttpServer())
        .patch('/api/panel/facebook-settings')
        .send({ campoExtra: 'x' })
        .expect(400);
      expect(mockService.upsert).not.toHaveBeenCalled();
    });
  });

  describe('GET /fca-config/sessions', () => {
    it('devuelve 200 con la lista de sesiones', async () => {
      app = await buildApp(okGuard);
      mockService.list.mockResolvedValue([{ session_key: 'default' }]);
      const res = await request(app.getHttpServer())
        .get('/api/panel/facebook-settings/sessions')
        .expect(200);
      expect(res.body.data).toEqual([{ session_key: 'default' }]);
    });
  });

  describe('POST /fca-config/sessions', () => {
    it('crea una sesión nueva vía upsert', async () => {
      app = await buildApp(okGuard);
      mockService.upsert.mockResolvedValue({ session_key: 'perfil-2' });
      const res = await request(app.getHttpServer())
        .post('/api/panel/facebook-settings/sessions')
        .send({ session_key: 'perfil-2', display_name: 'Perfil 2' })
        .expect(201);
      expect(res.body.data).toEqual({ session_key: 'perfil-2' });
      expect(mockService.upsert).toHaveBeenCalledWith('perfil-2', {
        session_key: 'perfil-2',
        display_name: 'Perfil 2',
      });
    });

    it('devuelve 400 si session_key tiene mayúsculas o símbolos inválidos', async () => {
      app = await buildApp(okGuard);
      await request(app.getHttpServer())
        .post('/api/panel/facebook-settings/sessions')
        .send({ session_key: 'Perfil_2' })
        .expect(400);
      expect(mockService.upsert).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /fca-config/sessions/:sessionKey', () => {
    it('elimina la sesión indicada', async () => {
      app = await buildApp(okGuard);
      mockService.remove.mockResolvedValue(undefined);
      await request(app.getHttpServer())
        .delete('/api/panel/facebook-settings/sessions/perfil-2')
        .expect(200);
      expect(mockService.remove).toHaveBeenCalledWith('perfil-2');
    });
  });
});
