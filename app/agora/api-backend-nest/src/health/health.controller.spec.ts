import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

const mockHealthService = {
  check: jest.fn().mockResolvedValue({
    status: 'ok',
    info: { database: { status: 'up' }, redis: { status: 'up' } },
    error: {},
    details: { database: { status: 'up' }, redis: { status: 'up' } },
  }),
};

describe('HealthController', () => {
  let app: INestApplication;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: mockHealthService }],
    }).compile();

    app = module.createNestApplication();
    await app.init();
  });

  afterEach(() => app.close());

  describe('GET /ping', () => {
    it('returns 200 pong', () => {
      return request(app.getHttpServer())
        .get('/ping')
        .expect(200)
        .expect('pong\n');
    });
  });

  describe('GET /ping/db', () => {
    it('returns 200 con status ok cuando DB y Redis están up', async () => {
      const res = await request(app.getHttpServer())
        .get('/ping/db')
        .expect(200);
      expect(res.body.status).toBe('ok');
    });

    it('delega los checks a healthService.check()', async () => {
      await request(app.getHttpServer()).get('/ping/db');
      expect(mockHealthService.check).toHaveBeenCalled();
    });
  });
});
