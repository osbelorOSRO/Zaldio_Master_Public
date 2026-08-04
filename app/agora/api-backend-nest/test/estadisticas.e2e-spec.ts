import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { APP_FILTER } from '@nestjs/core';
import * as crypto from 'crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { AuthModule } from '../src/auth/auth.module';
import { VAULT_GATEWAY } from '../src/auth/interfaces/vault-gateway.interface';
import { HttpExceptionFilter } from '../src/core/filters/http-exception.filter';
import { CacheService } from '../src/cache/cache.service';
import { PrismaService } from '../src/database/prisma/prisma.service';
import { EstadisticasModule } from '../src/estadisticas/estadisticas.module';

const FROM = '2026-07-01T00:00:00.000Z';
const TO = '2026-07-31T23:59:59.000Z';

type FilterCase = {
  name: string;
  query: Record<string, string>;
};

const ALL_PERMISOS = [
  'operacion_comercial',
  'supervision_threads',
  'configuracion_comercial',
  'metricas_supervision',
  'integraciones',
  'administracion',
];

const FILTER_CASES: FilterCase[] = [
  { name: 'sin filtros opcionales', query: {} },
  { name: 'solo canal', query: { canal: 'MARKETPLACE' } },
  { name: 'solo sex', query: { sex: 'MASCULINO' } },
  { name: 'solo age_range', query: { age_range: 'RANGO_25_34' } },
  {
    name: 'canal + sex',
    query: { canal: 'MARKETPLACE', sex: 'MASCULINO' },
  },
  {
    name: 'canal + age_range',
    query: { canal: 'MARKETPLACE', age_range: 'RANGO_25_34' },
  },
  {
    name: 'sex + age_range',
    query: { sex: 'MASCULINO', age_range: 'RANGO_25_34' },
  },
  {
    name: 'canal + sex + age_range',
    query: {
      canal: 'MARKETPLACE',
      sex: 'MASCULINO',
      age_range: 'RANGO_25_34',
    },
  },
];

const ENDPOINTS = [
  '/estadisticas/funnel',
  '/estadisticas/leads',
  '/estadisticas/ventas',
  '/estadisticas/semanal',
  '/estadisticas/anuncios',
  '/estadisticas/agentes',
  '/estadisticas/disponibilidad',
] as const;

function assertContinuousPlaceholders(sql: string, args: unknown[]) {
  const placeholders = [...sql.matchAll(/\$(\d+)/g)].map((match) =>
    Number(match[1]),
  );
  const unique = [...new Set(placeholders)].sort((a, b) => a - b);
  const max = unique.length > 0 ? unique[unique.length - 1] : 0;

  expect(args).toHaveLength(max);
  expect(unique).toEqual(Array.from({ length: max }, (_, index) => index + 1));
}

function resultForSql(sql: string): unknown[] {
  if (sql.includes('SELECT DISTINCT lt.canal')) {
    return [{ canal: 'MARKETPLACE' }];
  }
  if (sql.includes('AS total_threads')) {
    return [
      {
        total_threads: 0,
        responded: 0,
        reached_human: 0,
        won: 0,
      },
    ];
  }
  if (sql.includes('AS n8n_ok')) {
    return [{ n8n_ok: 0, n8n_total: 0, pre_ok: 0, pre_total: 0 }];
  }
  if (sql.includes('AS avg_ms')) {
    return [{ avg_ms: null }];
  }
  if (sql.includes('AS total') && sql.includes('AS via_thread')) {
    return [{ total: '0', via_thread: '0' }];
  }
  if (sql.includes('AS actors_bought')) {
    return [{ actors_bought: '0', actors_total: '0' }];
  }
  if (sql.includes('AS total_anuncios')) {
    return [{ total_anuncios: '0', total_conversaciones: '0' }];
  }
  if (sql.includes('AS ok_count') && sql.includes('AS fail_count')) {
    return [{ ok_count: '0', fail_count: '0', total: '0' }];
  }
  return [];
}

class PrismaMock {
  readonly $queryRawUnsafe = jest.fn((sql: string, ...args: unknown[]) => {
    assertContinuousPlaceholders(sql, args);
    return Promise.resolve(resultForSql(sql));
  });
}

class InMemoryCacheService {
  private readonly store = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | undefined> {
    return this.store.get(key) as T | undefined;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.store.set(key, value);
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    AuthModule,
    EstadisticasModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
class EstadisticasE2eModule {}

describe('EstadisticasController filtros dinamicos (e2e)', () => {
  let app: INestApplication;
  let token: string;
  let prisma: PrismaMock;

  beforeAll(async () => {
    process.env.TENANT_ID = 'agora-core';
    process.env.VAULT_ROLE_ID = process.env.VAULT_ROLE_ID || 'test-role-id';
    process.env.VAULT_SECRET_ID =
      process.env.VAULT_SECRET_ID || 'test-secret-id';
    process.env.VAULT_JWT_PRIVATE_KEY_PATH =
      process.env.VAULT_JWT_PRIVATE_KEY_PATH || 'test/jwt/private';
    process.env.VAULT_JWT_PUBLIC_KEY_PATH =
      process.env.VAULT_JWT_PUBLIC_KEY_PATH || 'test/jwt/public';

    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const vaultMock = {
      getSecretKey: async (path: string) =>
        path.includes('private') ? privateKey : publicKey,
      getSecretField: async () => '',
    };
    prisma = new PrismaMock();

    const moduleRef = await Test.createTestingModule({
      imports: [EstadisticasE2eModule],
    })
      .overrideProvider(VAULT_GATEWAY)
      .useValue(vaultMock)
      .overrideProvider(CacheService)
      .useValue(new InMemoryCacheService())
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    token = jwt.sign(
      {
        id: 1,
        rol: 'superadmin',
        tenant_id: 'agora-core',
        permisos: ALL_PERMISOS,
      },
      privateKey,
      { algorithm: 'RS256', expiresIn: '1h' },
    );
  });

  afterAll(async () => {
    await app.close();
  });

  const auth = () => ({ Authorization: `Bearer ${token}` });

  describe.each(ENDPOINTS)('GET %s', (endpoint) => {
    it.each(FILTER_CASES)(
      'responde 200 con rango julio 2026 y filtros: $name',
      async ({ query }) => {
        prisma.$queryRawUnsafe.mockClear();
        const res = await request(app.getHttpServer())
          .get(endpoint)
          .set(auth())
          .query({ from: FROM, to: TO, ...query })
          .expect(200);

        expect(res.body).not.toMatchObject({
          statusCode: 429,
        });
        expect(prisma.$queryRawUnsafe).toHaveBeenCalled();
      },
    );
  });

  it('GET /estadisticas/canales responde 200 con rango julio 2026', async () => {
    prisma.$queryRawUnsafe.mockClear();
    const res = await request(app.getHttpServer())
      .get('/estadisticas/canales')
      .set(auth())
      .query({ from: FROM, to: TO })
      .expect(200);

    expect(res.body).toEqual([{ canal: 'MARKETPLACE' }]);
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledTimes(1);
  });
});
