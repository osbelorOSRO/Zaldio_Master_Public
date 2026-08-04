// nestjs-doctor-ignore-file performance/no-orphan-modules -- se bootstrapea con `await import('./master/master-app.module')` en main.ts cuando APP_ROLE=master (import dinámico, invisible al análisis estático de imports de módulos)
import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import * as Joi from 'joi';
import { MasterDatabaseService } from './master-database.service';
import { MasterTenantsService } from './master-tenants.service';
import { MasterTenantsRepository } from './repositories/master-tenants.repository';
import { MasterTenantsController } from './master-tenants.controller';
import { MasterHealthController } from './master-health.controller';
import { MasterRuntimeAdminService } from './master-runtime-admin.service';
import { MasterTenantProvisioningService } from './master-tenant-provisioning.service';
import { TenantDatabaseProvisioningGateway } from './gateways/tenant-database-provisioning.gateway';
import { MasterTenantUsersService } from './master-tenant-users.service';
import { MasterAuthModule } from './master-auth.module';
import { MasterAccesosModule } from './master-accesos.module';
import { MasterUserProfileModule } from './master-user-profile.module';
import { MasterAuthBootstrapService } from './master-auth-bootstrap.service';
import { MasterAuthBootstrapRepository } from './repositories/master-auth-bootstrap.repository';
import { MasterAuditLogService } from './master-audit-log.service';
import { MasterAuditLogRepository } from './repositories/master-audit-log.repository';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      validationSchema: Joi.object({
        APP_ROLE: Joi.string().valid('master').default('master'),
        MASTER_DATABASE_URL: Joi.string().required(),
        MASTER_DATABASE_MAINTENANCE_DB: Joi.string().default('postgres'),
        WA_BACKEND_ADMIN_URL: Joi.string().uri().optional(),
        BAILEYS_INTERNAL_TOKEN: Joi.string().optional(),
        MASTER_HTTP_TIMEOUT_MS: Joi.number().integer().default(10000),
        PORT: Joi.number().integer().default(4002),
        CORS_ALLOWED_ORIGINS: Joi.string().optional(),
        NODE_ENV: Joi.string().default('production'),
        SWAGGER_ENABLED: Joi.string().default('false'),
        // Identidad propia de master (Vault, Redis, MinIO) — nunca las de tenant.
        VAULT_ADDR: Joi.string().uri().default('http://vault:8200'),
        MASTER_VAULT_ROLE_ID: Joi.string().required(),
        MASTER_VAULT_SECRET_ID: Joi.string().required(),
        MASTER_VAULT_JWT_PRIVATE_KEY_PATH: Joi.string().required(),
        MASTER_VAULT_JWT_PUBLIC_KEY_PATH: Joi.string().required(),
        REDIS_HOST: Joi.string().default('redis'),
        REDIS_PORT: Joi.number().integer().default(6379),
        REDIS_PASSWORD: Joi.string().optional(),
        MINIO_ENDPOINT: Joi.string().optional(),
        MINIO_PORT: Joi.number().integer().default(9000),
        MINIO_USE_SSL: Joi.string().default('false'),
        MINIO_BUCKET: Joi.string().default('agora-media'),
        MINIO_ACCESS_KEY: Joi.string().optional(),
        MINIO_SECRET_KEY: Joi.string().optional(),
        MEDIA_BASE_URL: Joi.string().optional(),
        PANEL_AUTH_COOKIE_DOMAIN: Joi.string().optional(),
        MASTER_SUPERADMIN_INVITATION_TOKEN: Joi.string().optional(),
      }),
    }),
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const isDev = config.get<string>('NODE_ENV') === 'development';
        return {
          pinoHttp: {
            level: isDev ? 'debug' : 'info',
            transport: isDev
              ? {
                  target: 'pino-pretty',
                  options: { colorize: true, singleLine: true },
                }
              : undefined,
            customProps: () => ({ appRole: 'master' }),
            redact: ['req.headers.authorization', 'req.headers.cookie'],
            serializers: {
              req(req: { id: string; method: string; url: string }) {
                return { id: req.id, method: req.method, url: req.url };
              },
            },
          },
        };
      },
    }),
    MasterAuthModule,
    MasterAccesosModule,
    MasterUserProfileModule,
  ],
  controllers: [MasterTenantsController, MasterHealthController],
  providers: [
    MasterDatabaseService,
    MasterAuthBootstrapRepository,
    MasterAuthBootstrapService,
    MasterRuntimeAdminService,
    TenantDatabaseProvisioningGateway,
    MasterTenantProvisioningService,
    MasterTenantsRepository,
    MasterTenantsService,
    MasterTenantUsersService,
    MasterAuditLogRepository,
    MasterAuditLogService,
  ],
})
export class MasterAppModule {}
