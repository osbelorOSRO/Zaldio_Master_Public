import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createHmac } from 'crypto';
import { getRuntimeSecret } from '../../shared/runtime-secrets';

export interface SimplificaEvaluationResultWebhook {
  readonly eventId: string;
  readonly payload: unknown;
}

/**
 * Entrega eventos del backend al inbox HTTP de SIMPLIFICA. El JSON se
 * serializa una vez: esos bytes son simultáneamente los que se firman y los
 * que se envían, para que el receptor pueda verificar la firma sobre rawBody.
 */
@Injectable()
export class SimplificaWebhookPublisherService {
  constructor(private readonly config: ConfigService) {}

  async publishEvaluationResult(
    event: SimplificaEvaluationResultWebhook,
  ): Promise<void> {
    const [url, secret] = await Promise.all([
      this.resolveRequired('SIMPLIFICA_EVALUATION_RESULT_WEBHOOK_URL'),
      this.resolveRequired('SIMPLIFICA_WEBHOOK_HMAC_SECRET'),
    ]);
    const rawBody = JSON.stringify(event.payload);
    const timestamp = String(Date.now());
    const signature = createHmac('sha256', secret)
      .update(rawBody + timestamp, 'utf8')
      .digest('hex');

    await axios.post(url, rawBody, {
      timeout: 20000,
      validateStatus: (status) => status >= 200 && status < 300,
      headers: {
        'Content-Type': 'application/json',
        'X-Event-Id': event.eventId,
        'X-Timestamp': timestamp,
        'X-Signature': signature,
      },
    });
  }

  private async resolveRequired(key: string): Promise<string> {
    const configured = this.config.get<string>(key)?.trim();
    if (configured) return configured;
    const integrationPath = this.config
      .get<string>('SIMPLIFICA_VAULT_INTEGRATION_PATH')
      ?.trim();
    const runtime = await getRuntimeSecret(
      key,
      integrationPath ? { path: integrationPath } : undefined,
    ).catch(() => undefined);
    if (runtime?.trim()) return runtime.trim();
    throw new Error(`${key} no está definido`);
  }
}
