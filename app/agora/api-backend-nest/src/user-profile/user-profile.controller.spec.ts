import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import request from 'supertest';
import { UserProfileController } from './user-profile.controller';
import { UserProfileService } from './user-profile.service';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';

const panelGuard = {
  canActivate: (ctx: any) => {
    ctx.switchToHttp().getRequest().userPayload = {
      id: 7,
      rol: 'agente',
      permisos: [],
    };
    return true;
  },
};

const mockService = {
  updateMe: jest.fn(),
  changeMyPassword: jest.fn(),
  initMy2faReconfigure: jest.fn(),
  confirmMy2faReconfigure: jest.fn(),
  getPhotoUrl: jest.fn(),
  uploadPhoto: jest.fn(),
  removePhoto: jest.fn(),
};

// Minimal 1×1 PNG
const TINY_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02,
  0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44,
  0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00, 0x00, 0x00, 0x02, 0x00,
  0x01, 0xe2, 0x21, 0xbc, 0x33, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
  0xae, 0x42, 0x60, 0x82,
]);

async function buildApp(authGuard: object): Promise<INestApplication> {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [UserProfileController],
    providers: [{ provide: UserProfileService, useValue: mockService }],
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
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  await app.init();
  return app;
}

describe('UserProfileController', () => {
  let app: INestApplication;

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => app?.close());

  describe('PATCH /api/panel/profile/me', () => {
    it('devuelve 200 con el perfil actualizado', async () => {
      app = await buildApp(panelGuard);
      mockService.updateMe.mockResolvedValue({
        id: 7,
        username: 'juan.perez',
        nombre: 'Juan',
        apellido: 'Actualizado',
        email: 'juan@test.cl',
        telefono: '+56912345678',
        rol: 'agente',
        permisos: [],
        features: {},
      });

      const res = await request(app.getHttpServer())
        .patch('/api/panel/profile/me')
        .send({ apellido: 'Actualizado' })
        .expect(200);

      expect(res.body.data).toHaveProperty('id', 7);
      expect(mockService.updateMe).toHaveBeenCalledWith(7, {
        apellido: 'Actualizado',
      });
    });

    it('rechaza campos no permitidos', async () => {
      app = await buildApp(panelGuard);
      await request(app.getHttpServer())
        .patch('/api/panel/profile/me')
        .send({ rolId: 9 })
        .expect(400);
    });

    it('devuelve 401 sin token', async () => {
      app = await buildApp({
        canActivate: () => {
          throw new UnauthorizedException();
        },
      });
      await request(app.getHttpServer())
        .patch('/api/panel/profile/me')
        .send({ nombre: 'Juan' })
        .expect(401);
    });
  });

  describe('POST /api/panel/profile/change-password', () => {
    it('devuelve 200 cuando cambia la contraseña propia', async () => {
      app = await buildApp(panelGuard);
      mockService.changeMyPassword.mockResolvedValue({
        message: 'Contraseña actualizada correctamente',
      });

      const res = await request(app.getHttpServer())
        .post('/api/panel/profile/change-password')
        .send({
          currentPassword: 'Actual123',
          newPassword: 'Nueva123',
          confirmarPassword: 'Nueva123',
        })
        .expect(200);

      expect(res.body.data).toHaveProperty(
        'message',
        'Contraseña actualizada correctamente',
      );
      expect(mockService.changeMyPassword).toHaveBeenCalledWith(7, {
        currentPassword: 'Actual123',
        newPassword: 'Nueva123',
        confirmarPassword: 'Nueva123',
      });
    });
  });

  describe('POST /api/panel/profile/2fa/reconfigure/init', () => {
    it('devuelve 200 con otpauth_url', async () => {
      app = await buildApp(panelGuard);
      mockService.initMy2faReconfigure.mockResolvedValue({
        otpauth_url: 'otpauth://totp/test',
      });

      const res = await request(app.getHttpServer())
        .post('/api/panel/profile/2fa/reconfigure/init')
        .send({ currentPassword: 'Actual123' })
        .expect(200);

      expect(res.body.data).toHaveProperty(
        'otpauth_url',
        'otpauth://totp/test',
      );
      expect(mockService.initMy2faReconfigure).toHaveBeenCalledWith(7, {
        currentPassword: 'Actual123',
      });
    });
  });

  describe('POST /api/panel/profile/2fa/reconfigure/confirm', () => {
    it('devuelve 200 al confirmar el nuevo 2FA', async () => {
      app = await buildApp(panelGuard);
      mockService.confirmMy2faReconfigure.mockResolvedValue({
        message: 'Autenticador 2FA configurado correctamente',
      });

      const res = await request(app.getHttpServer())
        .post('/api/panel/profile/2fa/reconfigure/confirm')
        .send({ totpCode: '123456' })
        .expect(200);

      expect(res.body.data).toHaveProperty(
        'message',
        'Autenticador 2FA configurado correctamente',
      );
      expect(mockService.confirmMy2faReconfigure).toHaveBeenCalledWith(7, {
        totpCode: '123456',
      });
    });
  });

  // --- GET /user-profile/photo ---

  describe('GET /user-profile/photo', () => {
    it('devuelve 200 con photoUrl cuando existe', async () => {
      app = await buildApp(panelGuard);
      mockService.getPhotoUrl.mockResolvedValue(
        'https://cdn.example.com/photo.jpg',
      );
      const res = await request(app.getHttpServer())
        .get('/api/panel/profile/photo')
        .expect(200);
      expect(res.body.data).toHaveProperty(
        'photoUrl',
        'https://cdn.example.com/photo.jpg',
      );
      expect(mockService.getPhotoUrl).toHaveBeenCalledWith(7);
    });

    it('devuelve 200 con photoUrl null cuando no hay foto', async () => {
      app = await buildApp(panelGuard);
      mockService.getPhotoUrl.mockResolvedValue(null);
      const res = await request(app.getHttpServer())
        .get('/api/panel/profile/photo')
        .expect(200);
      expect(res.body.data).toHaveProperty('photoUrl', null);
    });

    it('devuelve 401 sin token', async () => {
      app = await buildApp({
        canActivate: () => {
          throw new UnauthorizedException();
        },
      });
      await request(app.getHttpServer())
        .get('/api/panel/profile/photo')
        .expect(401);
    });
  });

  // --- POST /user-profile/photo ---

  describe('POST /user-profile/photo', () => {
    it('devuelve 200 con nueva photoUrl al subir archivo', async () => {
      app = await buildApp(panelGuard);
      mockService.uploadPhoto.mockResolvedValue(
        'https://cdn.example.com/new-photo.jpg',
      );
      const res = await request(app.getHttpServer())
        .post('/api/panel/profile/photo')
        .attach('photo', TINY_PNG, {
          filename: 'avatar.png',
          contentType: 'image/png',
        })
        .expect(201);
      expect(res.body.data).toHaveProperty(
        'photoUrl',
        'https://cdn.example.com/new-photo.jpg',
      );
      expect(mockService.uploadPhoto).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ originalname: 'avatar.png' }),
      );
    });

    it('devuelve 401 sin token', async () => {
      app = await buildApp({
        canActivate: () => {
          throw new UnauthorizedException();
        },
      });
      await request(app.getHttpServer())
        .post('/api/panel/profile/photo')
        .attach('photo', TINY_PNG, {
          filename: 'avatar.png',
          contentType: 'image/png',
        })
        .expect(401);
    });
  });

  // --- DELETE /user-profile/photo ---

  describe('DELETE /user-profile/photo', () => {
    it('devuelve 200 con ok:true al eliminar foto', async () => {
      app = await buildApp(panelGuard);
      mockService.removePhoto.mockResolvedValue(undefined);
      const res = await request(app.getHttpServer())
        .delete('/api/panel/profile/photo')
        .expect(200);
      expect(res.body.data).toHaveProperty('ok', true);
      expect(mockService.removePhoto).toHaveBeenCalledWith(7);
    });

    it('devuelve 401 sin token', async () => {
      app = await buildApp({
        canActivate: () => {
          throw new UnauthorizedException();
        },
      });
      await request(app.getHttpServer())
        .delete('/api/panel/profile/photo')
        .expect(401);
    });
  });
});
