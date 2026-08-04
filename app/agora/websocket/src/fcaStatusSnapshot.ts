import axios from 'axios';
import { logger } from './logger.js';

export type FcaMqttStatusSnapshot = {
  sessionKey: string;
  mqtt_connected: boolean;
  event: 'connected' | 'disconnected' | 'cycling';
  fb_user_id: string | null;
  fb_user_name: string | null;
  updated_at: string;
};

/**
 * Trae el último estado MQTT conocido de cada sesión FCA directo de NestJS
 * (fuente de verdad en memoria). Se usa para empujarle a un socket recién
 * conectado el estado real, en vez de depender de que llegue justo en el
 * próximo evento en vivo (que puede haber pasado segundos antes de que el
 * socket se conectara).
 *
 * Reintenta un par de veces con backoff corto: justo después de un deploy,
 * un socket puede conectarse a panel_websocket una fracción de segundo
 * antes de que el backend esté aceptando conexiones (ambos arrancan casi
 * en simultáneo).
 */
export async function fetchFcaMqttStatusSnapshot(): Promise<
  FcaMqttStatusSnapshot[]
> {
  const baseUrl = process.env.NESTJS_INTERNAL_URL;
  const token = process.env.FCA_INTERNAL_TOKEN;
  if (!baseUrl || !token) return [];

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await axios.get<FcaMqttStatusSnapshot[]>(
        `${baseUrl}/internal/fca/mqtt-statuses`,
        { headers: { 'x-internal-token': token }, timeout: 5000 },
      );
      return res.data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt === maxAttempts) {
        logger.error('No se pudo obtener snapshot de estado MQTT de FCA', {
          message,
          attempt,
        });
        return [];
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 500));
    }
  }
  return [];
}
