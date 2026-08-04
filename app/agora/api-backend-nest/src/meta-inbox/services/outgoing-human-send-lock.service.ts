import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { Redis } from 'ioredis';

const LOCK_TTL_MS = 60_000;

@Injectable()
export class OutgoingHumanSendLockService implements OnModuleDestroy {
  private readonly logger = new Logger(OutgoingHumanSendLockService.name);
  private readonly redis: Redis;

  constructor(config: ConfigService) {
    this.redis = new Redis({
      host: config.get<string>('REDIS_HOST'),
      port: config.get<number>('REDIS_PORT') ?? 6379,
      password: config.get<string>('REDIS_PASSWORD') || undefined,
      connectTimeout: 3_000,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    });
    this.redis.on('error', (error: Error) =>
      this.logger.error(
        `outgoing_human_send_lock_redis_error: ${error.message}`,
      ),
    );
  }

  async runExclusive<T>(sessionId: string, work: () => Promise<T>): Promise<T> {
    const key = `meta-inbox:outgoing-human-send-lock:${sessionId}`;
    const token = randomUUID();
    let acquired: string | null;
    try {
      acquired = await this.redis.set(key, token, 'PX', LOCK_TTL_MS, 'NX');
    } catch (error) {
      this.logger.error(
        `outgoing_human_send_lock_unavailable sessionId=${sessionId} error=${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException('outgoing_send_lock_unavailable');
    }
    if (acquired !== 'OK') {
      this.logger.warn(
        `outgoing_human_send_lock_contended sessionId=${sessionId}`,
      );
      throw new ConflictException('outgoing_message_send_in_progress');
    }
    try {
      return await work();
    } finally {
      try {
        await this.redis.eval(
          'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0',
          1,
          key,
          token,
        );
      } catch (error) {
        this.logger.error(
          `outgoing_human_send_lock_release_failed sessionId=${sessionId} error=${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  async onModuleDestroy() {
    await this.redis.quit().catch(() => this.redis.disconnect());
  }
}
