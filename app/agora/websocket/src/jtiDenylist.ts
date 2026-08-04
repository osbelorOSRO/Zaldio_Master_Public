import { Redis } from 'ioredis';
import { logger } from './logger.js';

const DENYLIST_PREFIX = 'auth:jwt:denylist';

let redis: Redis | null = null;

const getRedis = (): Redis => {
  if (redis) {
    return redis;
  }

  const host = process.env.REDIS_HOST;
  const port = Number(process.env.REDIS_PORT ?? 6379);

  if (!host) {
    throw new Error('REDIS_HOST no esta definido');
  }

  redis = new Redis({
    host,
    port,
    password: process.env.REDIS_PASSWORD || undefined,
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });

  redis.on('error', (error: Error) => {
    logger.error('Error en cliente Redis denylist JWT', {
      message: error.message,
    });
  });

  return redis;
};

export const isRevokedJti = async (jti?: string): Promise<boolean> => {
  if (!jti) {
    return false;
  }

  try {
    const client = getRedis();
    await client.connect().catch(() => undefined);
    const value = await client.get(`${DENYLIST_PREFIX}:${jti}`);
    return value === '1';
  } catch (error) {
    logger.error('No se pudo consultar denylist JWT en websocket. Fail-open activado', {
      message: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
};
