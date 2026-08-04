import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  HealthCheckError,
  HealthIndicator,
  HealthIndicatorResult,
} from '@nestjs/terminus';
import { Redis } from 'ioredis';

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  constructor(private readonly config: ConfigService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const host = this.config.get<string>('REDIS_HOST');
    const port = parseInt(this.config.get<string>('REDIS_PORT') || '6379', 10);
    const password = this.config.get<string>('REDIS_PASSWORD');

    if (!host) {
      return this.getStatus(key, true, { status: 'not_configured' });
    }

    const client = new Redis({
      host,
      port,
      password: password || undefined,
      connectTimeout: 3000,
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });

    try {
      await client.connect();
      const pong = await client.ping();
      await client.quit();
      return this.getStatus(key, pong === 'PONG');
    } catch (err) {
      await client.quit().catch(() => {});
      throw new HealthCheckError(
        'Redis check failed',
        this.getStatus(key, false, {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }
}
