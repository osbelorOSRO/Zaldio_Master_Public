import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder, OpenAPIObject } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';

export function createSwaggerDocument(
  app: NestExpressApplication,
  role: 'tenant' | 'master',
): OpenAPIObject {
  const builder = new DocumentBuilder().setVersion('1.0');

  if (role === 'tenant') {
    builder
      .setTitle('Agora Platform API')
      .setDescription('API interna del panel humano y automatizaciones N8N')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'panel-jwt',
      );
  } else {
    builder
      .setTitle('Agora Master API')
      .setDescription('API maestra para gestion de tenants y runtime');
  }

  return SwaggerModule.createDocument(app, builder.build());
}

export function configureSwagger(
  app: NestExpressApplication,
  config: ConfigService,
  role: 'tenant' | 'master',
): void {
  if (config.get<string>('SWAGGER_ENABLED') !== 'true') return;
  const document = createSwaggerDocument(app, role);
  SwaggerModule.setup('api-docs', app, document);
}
