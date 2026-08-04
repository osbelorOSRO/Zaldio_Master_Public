import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from 'crypto';
import { CacheService } from '../cache/cache.service';
import { UpdateFcaSessionDto } from './dto/update-fca-session.dto';
import {
  FcaConfigRepository,
  FcaSessionRow,
} from './repositories/fca-config.repository';

const ENCRYPTED_FIELDS = new Set(['app_state']);
const CACHE_TTL = 300;
export const DEFAULT_FCA_SESSION_KEY = 'default';

type FcaMqttStatus = {
  mqtt_connected: boolean;
  event: 'connected' | 'disconnected' | 'cycling';
  fb_user_id: string | null;
  fb_user_name: string | null;
  updated_at: string;
};

@Injectable()
export class FcaConfigService {
  private readonly logger = new Logger(FcaConfigService.name);
  private readonly encKey: Buffer;
  private readonly mqttStatusBySession = new Map<string, FcaMqttStatus>();

  constructor(
    private readonly repo: FcaConfigRepository,
    private readonly cache: CacheService,
    config: ConfigService,
  ) {
    const raw = config.get<string>('FCA_CONFIG_ENCRYPTION_KEY');
    if (!raw) throw new Error('FCA_CONFIG_ENCRYPTION_KEY no está definido');
    this.encKey = scryptSync(raw, 'fca_config_salt', 32);
  }

  private cacheKey(sessionKey: string): string {
    return `fca_session:${sessionKey}`;
  }

  private encrypt(plaintext: string): string {
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', this.encKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  private decrypt(ciphertext: string): string {
    const [ivHex, tagHex, encHex] = ciphertext.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const enc = Buffer.from(encHex, 'hex');
    const decipher = createDecipheriv('aes-256-gcm', this.encKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString(
      'utf8',
    );
  }

  private decryptRow(row: FcaSessionRow): Record<string, unknown> {
    const result: Record<string, unknown> = { ...row };
    if (typeof row.app_state === 'string' && row.app_state) {
      try {
        result.app_state = this.decrypt(row.app_state);
      } catch {
        result.app_state = null;
      }
    }
    return result;
  }

  private maskRow(row: Record<string, unknown>): Record<string, unknown> {
    const masked = { ...row };
    for (const field of ENCRYPTED_FIELDS) {
      if (masked[field]) masked[field] = '••••••••';
    }
    return masked;
  }

  private async getDecrypted(
    sessionKey: string,
  ): Promise<Record<string, unknown> | null> {
    const cached = await this.cache.get<Record<string, unknown>>(
      this.cacheKey(sessionKey),
    );
    if (cached) return cached;

    const row = await this.repo.findBySessionKey(sessionKey);
    if (!row) return null;

    const decrypted = this.decryptRow(row);
    await this.cache.set(this.cacheKey(sessionKey), decrypted, CACHE_TTL);
    return decrypted;
  }

  async list(): Promise<Record<string, unknown>[]> {
    const rows = await this.repo.findAll();
    return Promise.all(
      rows.map(async (row) => {
        const decrypted =
          (await this.getDecrypted(row.session_key)) ?? this.decryptRow(row);
        return this.maskRow(decrypted);
      }),
    );
  }

  async listEnabledInternal(): Promise<Record<string, unknown>[]> {
    const rows = await this.repo.findAllEnabled();
    return Promise.all(
      rows.map(
        async (row) =>
          (await this.getDecrypted(row.session_key)) ?? this.decryptRow(row),
      ),
    );
  }

  async get(
    sessionKey: string = DEFAULT_FCA_SESSION_KEY,
  ): Promise<Record<string, unknown>> {
    const decrypted = await this.getDecrypted(sessionKey);
    if (!decrypted) return {};
    return this.maskRow(decrypted);
  }

  async getSecret(sessionKey: string, field: string): Promise<string | null> {
    const decrypted = await this.getDecrypted(sessionKey);
    return (decrypted?.[field] as string | undefined) ?? null;
  }

  reveal(sessionKey: string, field: string): Promise<string | null> {
    if (!ENCRYPTED_FIELDS.has(field)) return Promise.resolve(null);
    return this.getSecret(sessionKey, field);
  }

  async upsert(
    sessionKey: string,
    dto: UpdateFcaSessionDto,
  ): Promise<Record<string, unknown>> {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined || key === 'session_key') continue;
      data[key] =
        ENCRYPTED_FIELDS.has(key) && typeof value === 'string' && value
          ? this.encrypt(value)
          : value;
    }

    await this.repo.upsert(sessionKey, data);

    await this.cache.del(this.cacheKey(sessionKey));
    this.logger.log(
      `fca_session actualizada session_key=${sessionKey}: ${Object.keys(data).join(', ')}`,
    );
    return this.get(sessionKey);
  }

  async remove(sessionKey: string): Promise<void> {
    const existing = await this.repo.findBySessionKey(sessionKey);
    if (!existing) throw new NotFoundException('Sesión FCA no encontrada');

    await this.repo.delete(sessionKey);
    await this.cache.del(this.cacheKey(sessionKey));
    this.mqttStatusBySession.delete(sessionKey);
  }

  async updateStatusFields(
    sessionKey: string,
    data: { fb_user_id?: string; fb_user_name?: string },
  ): Promise<void> {
    await this.upsert(sessionKey, data);
  }

  setMqttStatus(
    sessionKey: string,
    status: {
      mqtt_connected: boolean;
      event: 'connected' | 'disconnected' | 'cycling';
      fb_user_id?: string | null;
      fb_user_name?: string | null;
    },
  ): void {
    this.mqttStatusBySession.set(sessionKey, {
      ...status,
      fb_user_id: status.fb_user_id ?? null,
      fb_user_name: status.fb_user_name ?? null,
      updated_at: new Date().toISOString(),
    });
  }

  getMqttStatus(sessionKey: string): FcaMqttStatus | null {
    return this.mqttStatusBySession.get(sessionKey) ?? null;
  }

  /**
   * Snapshot de todos los estados MQTT conocidos, sin importar si la sesión
   * sigue existiendo en la base — lo consume panel_websocket para empujarle
   * el último estado real a cualquier socket que recién se conecta, en vez
   * de depender de que llegue justo en el segundo del próximo evento.
   */
  listAllMqttStatuses(): Array<{ sessionKey: string } & FcaMqttStatus> {
    return Array.from(this.mqttStatusBySession.entries()).map(
      ([sessionKey, status]) => ({ sessionKey, ...status }),
    );
  }
}
