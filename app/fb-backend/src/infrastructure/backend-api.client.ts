import axios from 'axios';
import { env } from '../config/env';
import type { FcaIngressEnvelope, FcaStatusUpdate } from '@agora/contracts/fb';
import { getRequestId } from '../request-context';

const client = axios.create({
  baseURL: env.nestjsInternalUrl,
  headers: { 'x-internal-token': env.fcaInternalToken },
  timeout: 10000,
});

client.interceptors.request.use((config) => {
  const requestId = getRequestId();
  if (requestId) {
    config.headers.set('X-Request-Id', requestId);
  }
  return config;
});

export async function postFcaStatus(data: FcaStatusUpdate): Promise<void> {
  await client.post('/internal/fca/status', data);
}

export async function postIncomingEvent(envelope: FcaIngressEnvelope): Promise<void> {
  await client.post('/internal/fca/events', envelope);
}
