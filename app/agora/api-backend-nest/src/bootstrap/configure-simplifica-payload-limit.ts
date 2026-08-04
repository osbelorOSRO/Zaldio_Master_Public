import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { Request, Response, NextFunction } from 'express';

/**
 * Límite de tamaño de payload para las rutas de SIMPLIFICA (TASK-065).
 *
 * El body-parser global de Nest ya aplica el límite por defecto de Express
 * (100 KB) a todas las rutas JSON, así que ese es el techo de base para
 * `/simplifica/*` sin configurar nada. Este middleware añade una perilla
 * ESPECÍFICA de SIMPLIFICA (`SIMPLIFICA_MAX_PAYLOAD_BYTES`) para poder
 * apretar ese límite solo en este dominio sin tocar el resto de la API, y
 * responde con un 413 con forma propia en vez del error crudo de Express.
 * Rechaza por `Content-Length` declarado antes de procesar el handler.
 */
export const DEFAULT_SIMPLIFICA_MAX_PAYLOAD_BYTES = 100 * 1024;

export function configureSimplificaPayloadLimit(
  app: NestExpressApplication,
  config: ConfigService,
): void {
  const configured = Number(config.get<string>('SIMPLIFICA_MAX_PAYLOAD_BYTES'));
  const maxBytes =
    Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_SIMPLIFICA_MAX_PAYLOAD_BYTES;

  app.use(
    '/simplifica',
    (req: Request, res: Response, next: NextFunction): void => {
      const header = req.headers['content-length'];
      if (header !== undefined) {
        const declared = Number(header);
        if (Number.isFinite(declared) && declared > maxBytes) {
          res.status(413).json({
            error: 'Payload demasiado grande para SIMPLIFICA',
            maxBytes,
          });
          return;
        }
      }
      next();
    },
  );
}
