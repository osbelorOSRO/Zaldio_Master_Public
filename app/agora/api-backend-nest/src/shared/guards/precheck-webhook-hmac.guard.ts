import {
  CanActivate,
  ExecutionContext,
  Injectable,
  RawBodyRequest,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { createHmac, timingSafeEqual } from 'crypto';
import { getRuntimeSecret } from '../runtime-secrets';

/** Ventana de replay: mismo criterio que SIMPLIFICA usa para verificar los
 * webhooks que backend le manda (simplifica-service/internal/transport/http/
 * handler.go's readVerified) — 5 minutos es margen suficiente para reintentos
 * con backoff de precheck-service sobre una red residencial inestable, sin
 * dejar una ventana de replay demasiado amplia. */
const REPLAY_WINDOW_MS = 5 * 60 * 1000;

/**
 * Autenticación precheck-service -> api-backend-nest para el push de
 * finalización de job (ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28,
 * docs-internal/activos). Mismo esquema que
 * SimplificaWebhookPublisherService ya usa para backend -> SIMPLIFICA
 * (X-Event-Id/X-Timestamp/X-Signature = HMAC-SHA256(rawBody + timestamp)),
 * reutilizado acá en vez de inventar uno nuevo — y el mismo que
 * simplifica-service's handler.go ya verifica del otro lado, así que los
 * tres servicios hablan el mismo idioma de firma.
 */
@Injectable()
export class PrecheckWebhookHmacGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const eventId = req.headers['x-event-id'] as string | undefined;
    const timestampHeader = req.headers['x-timestamp'] as string | undefined;
    const signatureHeader = req.headers['x-signature'] as string | undefined;
    const rawBody = req.rawBody;

    if (
      !eventId?.trim() ||
      !timestampHeader?.trim() ||
      !signatureHeader?.trim() ||
      !rawBody?.length
    ) {
      throw new UnauthorizedException('Firma de precheck-service requerida');
    }

    const timestampMs = Number(timestampHeader);
    if (
      !Number.isFinite(timestampMs) ||
      Math.abs(Date.now() - timestampMs) > REPLAY_WINDOW_MS
    ) {
      throw new UnauthorizedException(
        'Timestamp de precheck-service inválido o vencido',
      );
    }

    const secret = await getRuntimeSecret('PRECHECK_WEBHOOK_HMAC_SECRET');
    const expected = createHmac('sha256', secret)
      .update(Buffer.concat([rawBody, Buffer.from(timestampHeader, 'utf8')]))
      .digest();

    let providedBuffer: Buffer;
    try {
      providedBuffer = Buffer.from(signatureHeader, 'hex');
    } catch {
      throw new UnauthorizedException('Firma de precheck-service inválida');
    }

    if (
      providedBuffer.length !== expected.length ||
      !timingSafeEqual(providedBuffer, expected)
    ) {
      throw new UnauthorizedException('Firma de precheck-service inválida');
    }

    return true;
  }
}
