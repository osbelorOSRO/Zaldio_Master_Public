import axios from 'axios';
import { createHmac } from 'crypto';
import { SimplificaWebhookPublisherService } from './simplifica-webhook-publisher.gateway';

jest.mock('axios', () => ({ post: jest.fn() }));

describe('SimplificaWebhookPublisherService', () => {
  it('envía exactamente el JSON firmado y los headers HMAC', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_752_000_000_000);
    (axios.post as jest.Mock).mockResolvedValue({ status: 202 });
    const service = new SimplificaWebhookPublisherService({
      get: (key: string) =>
        ({
          SIMPLIFICA_EVALUATION_RESULT_WEBHOOK_URL:
            'http://simplifica:8080/webhooks/backend/evaluation-result',
          SIMPLIFICA_WEBHOOK_HMAC_SECRET: 'test-secret',
        })[key],
    } as any);
    const payload = { commercialCheckId: 'cc-1', decision: { approved: true } };
    const rawBody = JSON.stringify(payload);
    const timestamp = '1752000000000';

    await service.publishEvaluationResult({
      eventId: 'eval_result:cc-1',
      payload,
    });

    expect(axios.post).toHaveBeenCalledWith(
      'http://simplifica:8080/webhooks/backend/evaluation-result',
      rawBody,
      expect.objectContaining({
        timeout: 20000,
        headers: {
          'Content-Type': 'application/json',
          'X-Event-Id': 'eval_result:cc-1',
          'X-Timestamp': timestamp,
          'X-Signature': createHmac('sha256', 'test-secret')
            .update(rawBody + timestamp, 'utf8')
            .digest('hex'),
        },
      }),
    );
  });

  it('propaga una respuesta no 2xx para que el outbox la reintente', async () => {
    (axios.post as jest.Mock).mockRejectedValue(
      new Error('Request failed with status code 503'),
    );
    const service = new SimplificaWebhookPublisherService({
      get: (key: string) =>
        ({
          SIMPLIFICA_EVALUATION_RESULT_WEBHOOK_URL:
            'http://simplifica:8080/webhooks/backend/evaluation-result',
          SIMPLIFICA_WEBHOOK_HMAC_SECRET: 'test-secret',
        })[key],
    } as any);

    await expect(
      service.publishEvaluationResult({ eventId: 'event-1', payload: {} }),
    ).rejects.toThrow('503');
  });
});
