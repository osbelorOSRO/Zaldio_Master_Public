import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Request, Response, NextFunction } from 'express';
import { crearLimitadores } from '../shared/rate-limiter';

export function registerRateLimits(
  app: NestExpressApplication,
  config: ConfigService,
  role: 'tenant' | 'master',
): void {
  const rl = crearLimitadores(
    config.get<string>('REDIS_HOST')!,
    config.get<number>('REDIS_PORT') ?? 6379,
    config.get<string>('REDIS_PASSWORD'),
  );

  app.use('/api/auth/login', rl.limitadorLogin);
  app.use('/api/auth/registrar-usuario', rl.limitadorRegistro);
  app.use('/api/auth/reset-password', rl.limitadorRecuperacion);
  app.use('/api/auth/setup-2fa', rl.limitadorRecuperacion);
  app.use('/ping', rl.limitadorPing);

  if (role === 'tenant') {
    app.use('/media/guardar', rl.limitadorMediaGuardar);
    app.use('/media/upload-tts', rl.limitadorMediaUploadTts);
    app.use(
      /^\/api\/panel\/threads\/[^/]+\/send-media$/,
      rl.limitadorMediaSend,
    );
    app.use('/internal/baileys/events', rl.limitadorBaileysEvents);
    app.use('/meta-inbox/n8n', rl.limitadorN8n);
    app.use(
      /^\/api\/panel\/threads\/[^/]+\/send-(text|message)$/,
      rl.limitadorPanelEnvio,
    );
    app.use('/api/panel/threads', rl.limitadorPanelGeneral);
    app.use('/api/panel/shortcuts', rl.limitadorRespuestasRapidas);
    app.use(
      '/webhooks/meta',
      (req: Request, res: Response, next: NextFunction) =>
        req.method === 'POST'
          ? rl.limitadorWebhookMetaPost(req, res, next)
          : rl.limitadorWebhookMetaGet(req, res, next),
    );
    app.use('/legal', rl.limitadorLegal);
    app.use('/api/auth/sesiones-activas-admin', rl.limitadorSesionesAdmin);
    app.use('/api/auth/sesiones', rl.limitadorSesionesAdmin);
    app.use('/api/panel/settings', rl.limitadorSettings);
    app.use('/api/panel/sales', rl.limitadorSalesRecord);
    app.use('/simplifica', rl.limitadorSimplifica);
    app.use(/^\/$/, rl.limitadorRaiz);
  }
}
