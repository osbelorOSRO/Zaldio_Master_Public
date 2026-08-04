import { Injectable, Logger } from '@nestjs/common';
import { MasterCacheService } from './master-cache.service';

const DENYLIST_PREFIX = 'auth:jwt:denylist';

/** Fork de JtiDenylistService para master: usa MasterCacheService (namespace "master"). */
@Injectable()
export class MasterJtiDenylistService {
  private readonly logger = new Logger(MasterJtiDenylistService.name);

  constructor(private readonly cache: MasterCacheService) {}

  async revoke(jti: string, expiresAt: Date): Promise<void> {
    const ttlSeconds = Math.ceil((expiresAt.getTime() - Date.now()) / 1000);
    if (!jti || ttlSeconds <= 0) {
      return;
    }

    await this.cache.set(this.buildKey(jti), '1', ttlSeconds);
  }

  async isRevoked(jti: string): Promise<boolean> {
    if (!jti) {
      return false;
    }

    try {
      const value = await this.cache.get<string>(this.buildKey(jti));
      return value === '1';
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `No se pudo consultar denylist JWT (master). Fail-open activado: ${message}`,
      );
      return false;
    }
  }

  private buildKey(jti: string): string {
    return `${DENYLIST_PREFIX}:${jti}`;
  }
}
