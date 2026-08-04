import { Injectable, Inject, Optional } from '@nestjs/common';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';
import {
  buildTenantCacheKey,
  normalizeTenantId,
} from '../shared/tenant-context';

@Injectable()
export class CacheService {
  private readonly tenantId: string;

  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    @Optional() private readonly configService?: ConfigService,
  ) {
    this.tenantId = normalizeTenantId(
      this.configService?.get<string>('TENANT_ID'),
    );
  }

  private scopedKey(key: string): string {
    return buildTenantCacheKey(key, this.tenantId);
  }

  get<T = string>(key: string): Promise<T | undefined> {
    return this.cacheManager.get(this.scopedKey(key)) as Promise<T | undefined>;
  }

  async set<T = string>(key: string, value: T, ttl?: number): Promise<void> {
    const scopedKey = this.scopedKey(key);
    // Sólo usa número como argumento TTL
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
