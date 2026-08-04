import { Redis } from 'ioredis';
import { logger } from '../../shared/logger.js';

export type SessionRegistryRecord = {
  sessionId: string;
  tenantId: string | null;
  authFolder: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

const REDIS_KEY = 'wa:sessions:registry';

const registryBySession = new Map<string, SessionRegistryRecord>();

let redis: Redis | null = null;
let bootstrapPromise: Promise<void> | null = null;
let bootstrapped = false;

function normalizeRecord(
  input: Partial<SessionRegistryRecord> & Pick<SessionRegistryRecord, 'sessionId' | 'authFolder'>,
): SessionRegistryRecord {
  const now = new Date().toISOString();
  return {
    sessionId: String(input.sessionId).trim(),
    tenantId:
      typeof input.tenantId === 'string' && input.tenantId.trim()
        ? input.tenantId.trim()
        : null,
    authFolder: String(input.authFolder).trim(),
    enabled: input.enabled !== false,
    createdAt:
      typeof input.createdAt === 'string' && input.createdAt.trim()
        ? input.createdAt
        : now,
    updatedAt: now,
  };
}

function sortRecords(records: SessionRegistryRecord[]): SessionRegistryRecord[] {
  return records.sort((a, b) => a.sessionId.localeCompare(b.sessionId, 'en'));
}

function snapshotRecords(): SessionRegistryRecord[] {
  return sortRecords([...registryBySession.values()].map((record) => ({ ...record })));
}

function hydrateCache(records: SessionRegistryRecord[]): void {
  registryBySession.clear();
  for (const record of records) {
    if (!record.sessionId || !record.authFolder) continue;
    registryBySession.set(record.sessionId, normalizeRecord(record));
  }
}

async function ensureRedisBootstrapped(): Promise<void> {
  if (bootstrapped) return;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    const redisUrl = process.env.REDIS_INTERNAL_URL;
    if (!redisUrl) {
      logger.warn('REDIS_INTERNAL_URL no configurado — session registry solo en memoria');
      bootstrapped = true;
      return;
    }

    const password = process.env.REDIS_PASSWORD || undefined;
    redis = new Redis(redisUrl, password ? { password } : {});
    redis.on('error', (err: Error) => {
      logger.error('Redis error en session-registry', { message: err.message });
    });

    try {
      const raw = await redis.get(REDIS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          hydrateCache(
            parsed
              .filter((entry) => entry && typeof entry === 'object')
              .map((entry) =>
                normalizeRecord(
                  entry as Partial<SessionRegistryRecord> &
                    Pick<SessionRegistryRecord, 'sessionId' | 'authFolder'>,
                ),
              )
              .filter((entry) => entry.sessionId && entry.authFolder),
          );
        }
      }
    } catch (error) {
      logger.error('Error leyendo session registry desde Redis', { error: String(error) });
    }

    bootstrapped = true;
  })();

  await bootstrapPromise;
}

async function persistSnapshot(): Promise<void> {
  if (!redis) return;
  try {
    await redis.set(REDIS_KEY, JSON.stringify(snapshotRecords()));
  } catch (error) {
    logger.error('Error guardando session registry en Redis', { error: String(error) });
  }
}

export async function bootstrapSessionRegistry(): Promise<void> {
  await ensureRedisBootstrapped();
}

type MasterTenantSessionPayload = {
  sessionId?: string;
  tenantId?: string | null;
  authFolder?: string | null;
};

async function fetchJson<T>(url: string): Promise<T | null> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`master_fetch_failed:${response.status}:${await response.text()}`);
  }
  return (await response.json()) as T;
}

async function loadMasterTenantSessions(masterBackendUrl: string): Promise<SessionRegistryRecord[]> {
  const baseUrl = masterBackendUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) return [];

  const tenantsResponse = await fetch(`${baseUrl}/tenants`, {
    headers: { Accept: 'application/json' },
  });
  if (!tenantsResponse.ok) {
    throw new Error(
      `master_fetch_failed:${tenantsResponse.status}:${await tenantsResponse.text()}`,
    );
  }
  const tenantsPayload = (await tenantsResponse.json()) as
    | Array<{ id?: string | null }>
    | { items?: Array<{ id?: string | null }> };
  const tenants = Array.isArray(tenantsPayload)
    ? tenantsPayload
    : Array.isArray(tenantsPayload?.items)
      ? tenantsPayload.items
      : [];
  const now = new Date().toISOString();
  const records: SessionRegistryRecord[] = [];

  for (const tenant of tenants) {
    const tenantId = String(tenant?.id || '').trim();
    if (!tenantId) continue;

    const sessionsPayload = await fetchJson<{ items?: MasterTenantSessionPayload[] }>(
      `${baseUrl}/tenants/${encodeURIComponent(tenantId)}/sessions`,
    );
    const sessions = Array.isArray(sessionsPayload?.items) ? sessionsPayload.items : [];
    for (const session of sessions) {
      const sessionId = String(session?.sessionId || '').trim();
      if (!sessionId) continue;

      records.push(
        normalizeRecord({
          sessionId,
          tenantId: String(session?.tenantId || tenantId).trim() || tenantId,
          authFolder: String(session?.authFolder || sessionId).trim() || sessionId,
          enabled: true,
          createdAt: now,
        }),
      );
    }
  }

  return records;
}

export async function syncSessionRegistryFromMaster(masterBackendUrl?: string | null): Promise<void> {
  const normalized = typeof masterBackendUrl === 'string' ? masterBackendUrl.trim() : '';
  if (!normalized) return;

  try {
    const masterRecords = await loadMasterTenantSessions(normalized);
    for (const record of masterRecords) {
      registryBySession.set(record.sessionId, record);
    }
    if (masterRecords.length > 0) {
      await persistSnapshot();
    }
  } catch (error) {
    logger.warn('No se pudo sincronizar session registry desde master', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export function resetSessionRegistryForTests(): void {
  registryBySession.clear();
  if (redis) {
    void redis.quit().catch(() => undefined);
    redis = null;
  }
  bootstrapPromise = null;
  bootstrapped = false;
}

export function loadSessionRegistry(): SessionRegistryRecord[] {
  return snapshotRecords();
}

export function saveSessionRegistry(records: SessionRegistryRecord[]): void {
  hydrateCache(records);
  void persistSnapshot();
}

export function upsertSessionRegistryRecord(
  input: Partial<SessionRegistryRecord> & Pick<SessionRegistryRecord, 'sessionId' | 'authFolder'>,
): SessionRegistryRecord {
  const existing = registryBySession.get(input.sessionId);
  const next = normalizeRecord({
    ...existing,
    ...input,
    createdAt: existing?.createdAt ?? input.createdAt,
  });

  registryBySession.set(next.sessionId, next);
  void persistSnapshot();

  return next;
}

export function deleteSessionRegistryRecord(sessionId: string): void {
  const normalized = String(sessionId || '').trim();
  if (!normalized) return;
  registryBySession.delete(normalized);
  void persistSnapshot();
}
