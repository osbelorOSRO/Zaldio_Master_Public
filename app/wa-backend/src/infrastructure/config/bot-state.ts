import { Redis } from 'ioredis';
import { logger } from '../../shared/logger.js';

const LEGACY_DEFAULT_REDIS_KEY = 'wa:bot:paused';
const REDIS_KEY_PREFIX = 'wa:bot:paused:';

type BotStateInitOptions = {
  defaultSessionId?: string;
};

class BotState {
  private readonly pausedBySession = new Map<string, boolean>();
  private redis: Redis | null = null;
  private defaultSessionId = 'default';

  async init(options: BotStateInitOptions = {}): Promise<void> {
    this.defaultSessionId = String(options.defaultSessionId || 'default').trim() || 'default';
    const redisUrl = process.env.REDIS_INTERNAL_URL;
    if (!redisUrl) {
      logger.warn('REDIS_INTERNAL_URL no configurado — pausa del bot solo en memoria');
      return;
    }

    const password = process.env.REDIS_PASSWORD || undefined;
    this.redis = new Redis(redisUrl, password ? { password } : {});

    this.redis.on('error', (err: Error) => {
      logger.error('Redis error en bot-state', { message: err.message });
    });

    try {
      await this.loadInitialState();
      logger.info('Redis conectado para bot-state', {
        loadedSessions: this.pausedBySession.size,
      });
    } catch (err) {
      logger.error('Error leyendo estado inicial de Redis', { error: String(err) });
    }
  }

  isPaused(sessionId?: string): boolean {
    return this.pausedBySession.get(this.normalizeSessionId(sessionId)) === true;
  }

  setPaused(sessionId: string | undefined, value: boolean): void {
    const normalizedSessionId = this.normalizeSessionId(sessionId);
    this.pausedBySession.set(normalizedSessionId, value);
    if (this.redis) {
      this.redis.set(this.getRedisKey(normalizedSessionId), value ? '1' : '0').catch((err: Error) => {
        logger.error('Error guardando bot-state en Redis', { message: err.message });
      });
    }
  }

  snapshot(sessionId?: string): { sessionId: string; automationPaused: boolean } {
    const normalizedSessionId = this.normalizeSessionId(sessionId);
    return {
      sessionId: normalizedSessionId,
      automationPaused: this.isPaused(normalizedSessionId),
    };
  }

  private normalizeSessionId(sessionId?: string): string {
    return String(sessionId || this.defaultSessionId).trim() || this.defaultSessionId;
  }

  private getRedisKey(sessionId: string): string {
    if (sessionId === this.defaultSessionId) {
      return LEGACY_DEFAULT_REDIS_KEY;
    }
    return `${REDIS_KEY_PREFIX}${sessionId}`;
  }

  private async loadInitialState(): Promise<void> {
    if (!this.redis) return;

    const legacyDefault = await this.redis.get(LEGACY_DEFAULT_REDIS_KEY);
    this.pausedBySession.set(this.defaultSessionId, legacyDefault === '1');

    let cursor = '0';
    do {
      const [nextCursor, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        `${REDIS_KEY_PREFIX}*`,
        'COUNT',
        '100',
      );

      if (keys.length > 0) {
        const values = await this.redis.mget(keys);
        keys.forEach((key, index) => {
          const sessionId = key.slice(REDIS_KEY_PREFIX.length).trim();
          if (!sessionId) return;
          this.pausedBySession.set(sessionId, values[index] === '1');
        });
      }

      cursor = nextCursor;
    } while (cursor !== '0');
  }
}

export const botState = new BotState();
