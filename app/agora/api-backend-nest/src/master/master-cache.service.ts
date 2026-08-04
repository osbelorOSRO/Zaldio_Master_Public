import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';

const MASTER_CACHE_PREFIX = 'master';

/**
 * Fork de CacheService para master: prefijo de namespace fijo ("master"),
 * nunca TENANT_ID. Master no es un tenant — no debe compartir claves de
 * Redis con ningún tenant, sin importar qué TENANT_ID esté configurado.
 */
@Injectable()
export class MasterCacheService {
  constructor(@Inject(CACHE_MANAGER) private readonly cacheManager: Cache) {}

  private scopedKey(key: string): string {
    return `${MASTER_CACHE_PREFIX}:${key}`;
  }

  get<T = string>(key: string): Promise<T | undefined> {
    return this.cacheManager.get(this.scopedKey(key)) as Promise<T | undefined>;
  }

  async set<T = string>(key: string, value: T, ttl?: number): Promise<void> {
    const scopedKey = this.scopedKey(key);
    if (ttl) {
      await this.cacheManager.set(scopedKey, value, ttl);
    } else {
      await this.cacheManager.set(scopedKey, value);
    }
  }

  async del(key: string): Promise<void> {
    await this.cacheManager.del(this.scopedKey(key));
  }
}
