import { Injectable } from '@nestjs/common';
import { integration_type, type integration_config } from '@prisma/client';
import { CacheService } from '../cache/cache.service';
import { IntegrationConfigRepository } from './repositories/integration-config.repository';
import { UpdateIntegrationConfigDto } from './dto/update-integration-config.dto';

const CACHE_TTL = 60;

const DEFAULTS: Record<
  integration_type,
  Omit<integration_config, 'id' | 'updated_at'>
> = {
  WHATSAPP: {
    integration_type: 'WHATSAPP',
    welcome_enabled: true,
    welcome_text: null,
    simplifica_enabled: false,
    enabled_tramites: null,
  },
  META_PAGE: {
    integration_type: 'META_PAGE',
    welcome_enabled: true,
    welcome_text: null,
    simplifica_enabled: false,
    enabled_tramites: null,
  },
  META_INSTAGRAM: {
    integration_type: 'META_INSTAGRAM',
    welcome_enabled: true,
    welcome_text: null,
    simplifica_enabled: false,
    enabled_tramites: null,
  },
  FCA: {
    integration_type: 'FCA',
    welcome_enabled: true,
    welcome_text: null,
    simplifica_enabled: false,
    enabled_tramites: null,
  },
};

@Injectable()
export class IntegrationConfigService {
  constructor(
    private readonly repo: IntegrationConfigRepository,
    private readonly cache: CacheService,
  ) {}

  private cacheKey(type: integration_type): string {
    return `integration_config:${type}`;
  }

  async getConfig(type: integration_type): Promise<integration_config> {
    const cached = await this.cache.get<integration_config>(
      this.cacheKey(type),
    );
    if (cached) return cached;

    const row = await this.repo.upsert(type, DEFAULTS[type], {});

    await this.cache.set(this.cacheKey(type), row, CACHE_TTL);
    return row;
  }

  listConfigs(): Promise<integration_config[]> {
    const types: integration_type[] = [
      'WHATSAPP',
      'META_PAGE',
      'META_INSTAGRAM',
      'FCA',
    ];
    return Promise.all(types.map((t) => this.getConfig(t)));
  }

  async updateConfig(
    type: integration_type,
    dto: UpdateIntegrationConfigDto,
  ): Promise<integration_config> {
    const row = await this.repo.upsert(
      type,
      { ...DEFAULTS[type], ...dto },
      dto,
    );
    await this.cache.del(this.cacheKey(type));
    return row;
  }
}
