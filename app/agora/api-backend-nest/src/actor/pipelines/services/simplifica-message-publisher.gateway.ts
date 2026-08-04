import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createHmac } from 'crypto';
import { getRuntimeSecret } from '../../../shared/runtime-secrets';

@Injectable()
export class SimplificaMessagePublisherService {
  constructor(private readonly config: ConfigService) {}

  async publish(payload: Record<string, unknown>): Promise<void> {
    const url = await this.required(
      'SIMPLIFICA_MESSAGE_DELEGATION_WEBHOOK_URL',
    );
    const secret = await this.required('SIMPLIFICA_WEBHOOK_HMAC_SECRET');
    const body = JSON.stringify({
      externalEventId: payload.externalEventId,
      actorExternalId: payload.actorExternalId,
      sessionId: payload.sessionId,
      occurredAt: payload.occurredAt,
      message: payload.message,
    });
    const timestamp = String(Date.now());
    const signature = createHmac('sha256', secret)
      .update(body + timestamp, 'utf8')
      .digest('hex');
    await axios.post(url, body, {
      timeout: 20000,
      validateStatus: (status) => status >= 200 && status < 300,
      headers: {
        'Content-Type': 'application/json',
        'X-Event-Id': String(payload.externalEventId),
        'X-Timestamp': timestamp,
        'X-Signature': signature,
      },
    });
  }

  private async required(key: string): Promise<string> {
    const configured = this.config.get<string>(key)?.trim();
    if (configured) return configured;
    const path = this.config
      .get<string>('SIMPLIFICA_VAULT_INTEGRATION_PATH')
      ?.trim();
    const value = await getRuntimeSecret(
      key,
      path ? { path } : undefined,
    ).catch(() => undefined);
    if (!value?.trim()) throw new Error(`${key} no está definido`);
    return value.trim();
  }
}
