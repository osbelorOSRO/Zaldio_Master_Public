import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Logger } from 'nestjs-pino';
import { NestExpressApplication } from '@nestjs/platform-express';

import { MetaConfigService } from './meta-config/meta-config.service';
import {
  setMetaConfigService,
  setVaultService,
} from './shared/runtime-secrets';
import { VaultService } from './auth/vault.service';
import { configureCors } from './bootstrap/configure-cors';
import { configureValidation } from './bootstrap/configure-validation';
import { configureSwagger } from './bootstrap/configure-swagger';
import { registerRateLimits } from './bootstrap/register-rate-limits';
import { configureSimplificaPayloadLimit } from './bootstrap/configure-simplifica-payload-limit';

async function bootstrapTenantApp() {
  const { AppModule } = await import('./app.module');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    bufferLogs: true,
  });

  app.useLogger(app.get(Logger));
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.enableShutdownHooks();

  setMetaConfigService(app.get(MetaConfigService));
  setVaultService(app.get(VaultService));

  const config = app.get(ConfigService);
  configureCors(app, config);
  configureValidation(app);
  configureSwagger(app, config, 'tenant');
  registerRateLimits(app, config, 'tenant');
  configureSimplificaPayloadLimit(app, config);

  const port = config.get<number>('PORT') ?? 4001;
  await app.listen(port);
}

async function bootstrapMasterApp() {
  const { MasterAppModule } = await import('./master/master-app.module');
  const app = await NestFactory.create<NestExpressApplication>(
    MasterAppModule,
    {
      bufferLogs: true,
    },
  );

  app.useLogger(app.get(Logger));
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.enableShutdownHooks();

  const config = app.get(ConfigService);
  configureCors(app, config);
  configureValidation(app);
  configureSwagger(app, config, 'master');
  registerRateLimits(app, config, 'master');

  const port = config.get<number>('PORT') ?? 4002;
  await app.listen(port);
}

async function bootstrap() {
  const appRole = process.env.APP_ROLE === 'master' ? 'master' : 'tenant';
  if (appRole === 'master') {
    await bootstrapMasterApp();
    return;
  }
  await bootstrapTenantApp();
}

bootstrap();
