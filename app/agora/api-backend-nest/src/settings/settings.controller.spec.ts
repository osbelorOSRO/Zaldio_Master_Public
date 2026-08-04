import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import request from 'supertest';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards/require-permission.guard';

const WITH_PERM = {
  id: 12,
  username: 'obeltran',
  rol: 'superadmin',
  permisos: ['configuracion_comercial'],
};
const WITHOUT_PERM = {
  id: 19,
  username: 'fmartinez',
  rol: 'agente',
  permisos: [],
};

const makeAuthGuard = (payload: object) => ({
  canActivate: (ctx: any) => {
    ctx.switchToHttp().getRequest().userPayload = payload;
    return true;
  },
});

const mockService = {
  listTransitionRules: jest.fn(),
  updateTransitionThreshold: jest.fn(),
  listSignalScoringRules: jest.fn(),
  updateSignalDelta: jest.fn(),
  getThreadAssignmentSettings: jest.fn(),
  updateThreadAssignmentSettings: jest.fn(),
};

async function buildApp(authGuard: object): Promise<INestApplication> {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [SettingsController],
    providers: [
      { provide: SettingsService, useValue: mockService },
      Reflector,
      RequirePermissionGuard,
    ],
  })
    .overrideGuard(PanelJwtAuthGuard)
    .useValue(authGuard)
    .compile();

  const app = module.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.init();
  return app;
}

describe('SettingsController', () => {
  let app: INestApplication;

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => app?.close());

  // --- GET /settings/transition-rules ---

  describe('GET /settings/transition-rules', () => {
    it('returns 200 with transition rules list', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      mockService.listTransitionRules.mockResolvedValue([
        { id: 'a1b2c3d4-e5f6-4789-8012-abcdef012345' },
      ]);
      const res = await request(app.getHttpServer())
        .get('/api/panel/settings/transition-rules')
        .expect(200);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('returns 403 when permission is missing', async () => {
      app = await buildApp(makeAuthGuard(WITHOUT_PERM));
      await request(app.getHttpServer())
        .get('/api/panel/settings/transition-rules')
        .expect(403);
    });

    it('returns 401 when token is absent', async () => {
      app = await buildApp({
        canActivate: () => {
          throw new UnauthorizedException();
        },
      });
      await request(app.getHttpServer())
        .get('/api/panel/settings/transition-rules')
        .expect(401);
    });
  });

  // --- PATCH /settings/transition-rules/:id ---

  describe('PATCH /settings/transition-rules/:id', () => {
    it('returns 200 on valid threshold update', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      mockService.updateTransitionThreshold.mockResolvedValue({
        id: 'a1b2c3d4-e5f6-4789-8012-abcdef012345',
        score_threshold: 75,
      });
      const res = await request(app.getHttpServer())
        .patch(
          '/api/panel/settings/transition-rules/a1b2c3d4-e5f6-4789-8012-abcdef012345',
        )
        .send({ score_threshold: 75 })
        .expect(200);
      expect(res.body.data).toHaveProperty('score_threshold', 75);
      expect(mockService.updateTransitionThreshold).toHaveBeenCalledWith(
        'a1b2c3d4-e5f6-4789-8012-abcdef012345',
        75,
      );
    });

    it('returns 400 when score_threshold is missing', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      await request(app.getHttpServer())
        .patch(
          '/api/panel/settings/transition-rules/a1b2c3d4-e5f6-4789-8012-abcdef012345',
        )
        .send({})
        .expect(400);
    });

    it('returns 400 when score_threshold is not a number', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      await request(app.getHttpServer())
        .patch(
          '/api/panel/settings/transition-rules/a1b2c3d4-e5f6-4789-8012-abcdef012345',
        )
        .send({ score_threshold: 'alto' })
        .expect(400);
    });

    it('returns 403 when permission is missing', async () => {
      app = await buildApp(makeAuthGuard(WITHOUT_PERM));
      await request(app.getHttpServer())
        .patch(
          '/api/panel/settings/transition-rules/a1b2c3d4-e5f6-4789-8012-abcdef012345',
        )
        .send({ score_threshold: 75 })
        .expect(403);
    });
  });

  // --- GET /settings/signal-scoring-rules ---

  describe('GET /settings/signal-scoring-rules', () => {
    it('returns 200 with scoring rules list', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      mockService.listSignalScoringRules.mockResolvedValue([
        { id: 'b2c3d4e5-f6a1-4890-9123-bcdef0123456' },
      ]);
      const res = await request(app.getHttpServer())
        .get('/api/panel/settings/signal-scoring-rules')
        .expect(200);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('returns 403 when permission is missing', async () => {
      app = await buildApp(makeAuthGuard(WITHOUT_PERM));
      await request(app.getHttpServer())
        .get('/api/panel/settings/signal-scoring-rules')
        .expect(403);
    });
  });

  // --- PATCH /settings/signal-scoring-rules/:id ---

  describe('PATCH /settings/signal-scoring-rules/:id', () => {
    it('returns 200 on valid delta update', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      mockService.updateSignalDelta.mockResolvedValue({
        id: 'b2c3d4e5-f6a1-4890-9123-bcdef0123456',
        delta: 10,
      });
      const res = await request(app.getHttpServer())
        .patch(
          '/api/panel/settings/signal-scoring-rules/b2c3d4e5-f6a1-4890-9123-bcdef0123456',
        )
        .send({ delta: 10 })
        .expect(200);
      expect(res.body.data).toHaveProperty('delta', 10);
      expect(mockService.updateSignalDelta).toHaveBeenCalledWith(
        'b2c3d4e5-f6a1-4890-9123-bcdef0123456',
        10,
      );
    });

    it('returns 400 when delta is missing', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      await request(app.getHttpServer())
        .patch(
          '/api/panel/settings/signal-scoring-rules/b2c3d4e5-f6a1-4890-9123-bcdef0123456',
        )
        .send({})
        .expect(400);
    });

    it('returns 400 when delta is not a number', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      await request(app.getHttpServer())
        .patch(
          '/api/panel/settings/signal-scoring-rules/b2c3d4e5-f6a1-4890-9123-bcdef0123456',
        )
        .send({ delta: 'mucho' })
        .expect(400);
    });

    it('returns 403 when permission is missing', async () => {
      app = await buildApp(makeAuthGuard(WITHOUT_PERM));
      await request(app.getHttpServer())
        .patch(
          '/api/panel/settings/signal-scoring-rules/b2c3d4e5-f6a1-4890-9123-bcdef0123456',
        )
        .send({ delta: 10 })
        .expect(403);
    });
  });

  describe('GET /settings/thread-assignment', () => {
    it('returns 200 with current assignment settings', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      mockService.getThreadAssignmentSettings.mockResolvedValue({
        mode: 'round_robin',
        assignment_scope: 'by_phone_access',
      });

      const res = await request(app.getHttpServer())
        .get('/api/panel/settings/thread-assignment')
        .expect(200);

      expect(res.body.data).toHaveProperty('mode', 'round_robin');
    });
  });

  describe('PATCH /settings/thread-assignment', () => {
    it('returns 200 on valid assignment policy update', async () => {
      app = await buildApp(makeAuthGuard(WITH_PERM));
      mockService.updateThreadAssignmentSettings.mockResolvedValue({
        mode: 'claim',
        assignment_scope: 'all_agents',
        allow_reassignment: false,
      });

      const res = await request(app.getHttpServer())
        .patch('/api/panel/settings/thread-assignment')
        .send({
          mode: 'claim',
          assignment_scope: 'all_agents',
          allow_reassignment: false,
        })
        .expect(200);

      expect(res.body.data).toHaveProperty('mode', 'claim');
      expect(mockService.updateThreadAssignmentSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'claim',
          assignment_scope: 'all_agents',
          allow_reassignment: false,
        }),
      );
    });
  });
});
