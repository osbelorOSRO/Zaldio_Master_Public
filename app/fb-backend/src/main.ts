import { env } from './config/env';
import { GoTransportGateway } from './application/go-transport.gateway';
import { createApp } from './app';
import { logger } from './logger';

function bootstrap() {
  const gateway = new GoTransportGateway();
  const app = createApp(gateway, env.fcaInternalToken);

  app.listen(env.port, '0.0.0.0', () => {
    logger.info('FB backend escuchando', { port: env.port });
  });

  // Conectar al microservicio Go después de que el servidor esté arriba
  gateway.connect().catch((err) => {
    logger.error('Error al conectar con Go transport', { error: String(err) });
  });
}

try {
  bootstrap();
} catch (err) {
  logger.error('Error crítico al iniciar fb-backend', { error: String(err) });
  process.exit(1);
}
