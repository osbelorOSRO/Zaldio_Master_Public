import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, UnauthorizedException } from '@nestjs/common';
import request from 'supertest';
import { MetaConfigController } from './meta-config.controller';
import { MetaConfigService } from './meta-config.service';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards/require-permission.guard';
import { Reflector } from '@nestjs/core';

const superadminGuard = {
  canActivate: (ctx: any) => {
    ctx.switchToHttp().getRequest().userPayload = {
      id: 12,
      rol: 'superadmin',
      permisos: ['integraciones'],
    };
    return true;
  },
};

const mockService = {
  get: jest.fn(),
  reveal: jest.fn(),
  upsert: jest.fn(),
};

async function buildApp(authGuard: object): Promise<INestApplication> {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [MetaConfigController],
    providers: [
      RequirePermissionGuard,
      Reflector,
      { provide: MetaConfigService, useValue: mockService },
    ],
  })
    .overrideGuard(PanelJwtAuthGuard)
    .useValue(authGuard)
    .compile();

  const app = module.createNestApplication();
  await app.init();
  return app;
}

describe('MetaConfigController', () => {
  let app: INestApplication;

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => app?.close());

  // --- GET /meta-config ---

  describe('GET /meta-config', () => {
    it('returns 200 with config (sensitive fields masked)', async () => {
      app = await buildApp(superadminGuard);
      mockService.get.mockResolvedValue({
        app_id: '123',
        app_secret: '***',
        display_name: 'Agora',
      });
      const res = await request(app.getHttpServer())
        .get('/api/panel/meta-settings')
        .expect(200);
      expect(res.body.data).toHaveProperty('app_id');
    });

    it('returns 401 when token is absent', async () => {
      app = await buildApp({
        canActivate: () => {
          throw new UnauthorizedException();
        },
      });
      await request(app.getHttpServer())
        .get('/api/panel/meta-settings')
        .expect(401);
    });
  });

  // --- GET /meta-config/reveal/:field ---

  describe('GET /meta-config/reveal/:field', () => {
    it('returns 200 with revealed field value', async () => {
      app = await buildApp(superadminGuard);
      mockService.reveal.mockResolvedValue('secret_value_xyz');
      const res = await request(app.getHttpServer())
        .get('/api/panel/meta-settings/reveal/app_secret')
        .expect(200);
      expect(res.body.data).toHaveProperty('value', 'secret_value_xyz');
      expect(mockService.reveal).toHaveBeenCalledWith('app_secret');
    });

    it('returns 401 when token is absent', async () => {
      app = await buildApp({
        canActivate: () => {
          throw new UnauthorizedException();
        },
      });
      await request(app.getHttpServer())
        .get('/api/panel/meta-settings/reveal/app_secret')
        .expect(401);
    });
  });

  // --- PATCH /meta-config ---

  describe('PATCH /meta-config', () => {
    it('returns 200 on valid update', async () => {
      app = await buildApp(superadminGuard);
      mockService.upsert.mockResolvedValue({ display_name: 'Agora V2' });
      const res = await request(app.getHttpServer())
        .patch('/api/panel/meta-settings')
        .send({ display_name: 'Agora V2' })
        .expect(200);
      expect(res.body.data).toHaveProperty('display_name', 'Agora V2');
      expect(mockService.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ display_name: 'Agora V2' }),
      );
    });

    it('returns 400 when unknown field is sent', async () => {
      app = await buildApp(superadminGuard);
      await request(app.getHttpServer())
        .patch('/api/panel/meta-settings')
        .send({ campo_inexistente: 'valor' })
        .expect(400);
    });

    it('returns 200 with empty body (all fields optional)', async () => {
      app = await buildApp(superadminGuard);
      mockService.upsert.mockResolvedValue({});
      await request(app.getHttpServer())
        .patch('/api/panel/meta-settings')
        .send({})
        .expect(200);
    });

    it('returns 401 when token is absent', async () => {
      app = await buildApp({
        canActivate: () => {
          throw new UnauthorizedException();
        },
      });
      await request(app.getHttpServer())
        .patch('/api/panel/meta-settings')
        .send({ display_name: 'X' })
        .expect(401);
    });
  });
});
