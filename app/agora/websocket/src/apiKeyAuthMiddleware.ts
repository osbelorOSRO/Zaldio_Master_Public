import { Request, Response, NextFunction } from 'express';
import { VaultService } from './vaultService.js';
import { safeCompare } from './safeCompare.js';
import { logger } from './logger.js';

const vaultService = new VaultService();

const KEY_TTL_MS = 5 * 60 * 1000; // 5 minutes

let cachedApiKey: string | null = null;
let cachedAt = 0;
let refreshPromise: Promise<void> | null = null;

export const _resetCacheForTest = () => {
  cachedApiKey = null;
  cachedAt = 0;
  refreshPromise = null;
};

async function refreshKey(): Promise<void> {
  const fromEnv = process.env.API_KEY_WS;
  if (fromEnv && fromEnv.trim()) {
    cachedApiKey = fromEnv.trim();
    cachedAt = Date.now();
    return;
  }

  const path = process.env.VAULT_WEBSOCKET_SECRETS_PATH;
  if (!path?.trim()) {
    throw new Error('VAULT_WEBSOCKET_SECRETS_PATH no esta definido');
  }

  cachedApiKey = await vaultService.getSecretKey(path, 'API_KEY_WS');
  cachedAt = Date.now();
}

// Stale-while-revalidate: serve stale value immediately, refresh in background.
// Only throws if there is no cached value at all.
const getExpectedApiKey = async (): Promise<string> => {
  const now = Date.now();
  const isExpired = now - cachedAt > KEY_TTL_MS;

  if (!cachedApiKey) {
    // First load — must succeed before serving any request.
    await refreshKey();
    return cachedApiKey!;
  }

  if (isExpired && !refreshPromise) {
    // Serve stale while refreshing in background.
    refreshPromise = refreshKey()
      .catch((err) => logger.error('Error refrescando API key websocket', { error: String(err) }))
      .finally(() => { refreshPromise = null; });
  }

  return cachedApiKey;
};

export const apiKeyAuthMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const apiKey = req.headers['x-api-key'];
    const expected = await getExpectedApiKey();
    if (typeof apiKey !== 'string' || !safeCompare(apiKey, expected)) {
      res.status(403).json({ error: 'No autorizado' });
      return;
    }
    next();
  } catch (error) {
    logger.error('Error validando API key websocket', { error: String(error) });
    res.status(500).json({ error: 'Error interno validando API key' });
  }
};
