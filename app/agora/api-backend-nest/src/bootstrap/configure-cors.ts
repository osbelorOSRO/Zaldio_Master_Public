import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PANEL_CSRF_HEADER } from '../auth/panel-auth-cookie';

export function configureCors(
  app: NestExpressApplication,
  config: ConfigService,
): void {
  const origins = (
    config.get<string>('CORS_ALLOWED_ORIGINS') ??
    'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', PANEL_CSRF_HEADER],
  });
}
