import { Redis } from 'ioredis';
import { env } from '../../config/env.js';
import { logger } from '../../shared/logger.js';

export type TenantBackendRouteRecord = {
  tenantId: string;
  backendUrl: string;
  createdAt: string;
  updatedAt: string;
};

const REDIS_KEY = 'wa:tenant-backend-routes';

function extractHost(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    // Credenciales embebidas en la URL no se permiten.
    if (parsed.username || parsed.password) return null;
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

function getAllowedHosts(): { set: Set<string>; allowAll: boolean } {
  const set = new Set<string>();
  for (const internal of [env.apiBackendUrl, env.masterBackendUrl]) {
    const host = internal ? extractHost(internal) : null;
    if (host) set.add(host);
  }

  let allowAll = false;
  for (const entry of (process.env.WA_BACKEND_ROUTING_ALLOWED_HOSTS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)) {
    if (entry === '*') {
      allowAll = true;
      continue;
    }
    set.add(entry);
  }

  return { set, allowAll };
}

export function isAllowedBackendUrl(backendUrl: string): boolean {
  const host = extractHost(String(backendUrl || '').trim());
  if (!host) return false;
  const { set, allowAll } = getAllowedHosts();
  return allowAll || set.has(host);
}

const routesByTenant = new Map<string, TenantBackendRouteRecord>();
let redis: Redis | null = null;
let bootstrapPromise: Promise<void> | null = null;
let bootstrapped = false;

function normalizeRecord(input: {
  tenantId: string;
  backendUrl: string;
  createdAt?: string;
  updatedAt?: string;
}): TenantBackendRouteRecord {
  const now = new Date().toISOString();
  return {
    tenantId: String(input.tenantId || '').trim(),
    backendUrl: String(input.backendUrl || '').trim().replace(/\/+$/, ''),
    createdAt: input.createdAt || now,
    updatedAt: input.updatedAt || now,
  };
}

function snapshotRecords(): TenantBackendRouteRecord[] {
  return [...routesByTenant.values()]
    .map((record) => ({ ...record }))
    .sort((a, b) => a.tenantId.localeCompare(b.tenantId, 'en'));
}

function hydrateCache(records: TenantBackendRouteRecord[]): void {
  routesByTenant.clear();
  for (const record of records) {
    if (!record.tenantId || !record.backendUrl) continue;
    routesByTenant.set(record.tenantId, normalizeRecord(record));
  }
}

async function ensureRedisBootstrapped(): Promise<void> {
  if (bootstrapped) return;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    const redisUrl = process.env.REDIS_INTERNAL_URL;
    if (!redisUrl) {
      logger.warn('REDIS_INTERNAL_URL no configurado — rutas de tenant solo en memoria');
      bootstrapped = true;
      return;
    }

    const password = process.env.REDIS_PASSWORD || undefined;
    redis = new Redis(redisUrl, password ? { password } : {});
    redis.on('error', (err: Error) => {
      logger.error('Redis error en tenant-backend-routing', { message: err.message });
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
                normalizeRecord(entry as TenantBackendRouteRecord),
              )
              .filter((entry) => entry.tenantId && entry.backendUrl),
          );
        }
      }
    } catch (error) {
      logger.error('Error leyendo rutas de tenant desde Redis', { error: String(error) });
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
    logger.error('Error guardando rutas de tenant en Redis', { error: String(error) });
  }
}

function loadFallbackBackendUrl(): string {
  return env.apiBackendUrl.replace(/\/+$/, '');
}

export async function bootstrapTenantBackendRoutes(): Promise<void> {
  await ensureRedisBootstrapped();
}

export function loadTenantBackendRoutes(): TenantBackendRouteRecord[] {
  return snapshotRecords();
}

export function saveTenantBackendRoutes(records: TenantBackendRouteRecord[]): void {
  hydrateCache(records);
  void persistSnapshot();
}

export function upsertTenantBackendRoute(input: {
  tenantId: string;
  backendUrl: string;
}): TenantBackendRouteRecord {
  const tenantId = String(input.tenantId || '').trim();
  const backendUrl = String(input.backendUrl || '').trim().replace(/\/+$/, '');
  if (!tenantId) throw new Error('tenantId requerido');
  if (!backendUrl) throw new Error('backendUrl requerido');
  if (!isAllowedBackendUrl(backendUrl)) {
    throw new Error('backendUrl no permitido');
  }

  const existing = routesByTenant.get(tenantId);
  const next = normalizeRecord({
    tenantId,
    backendUrl,
    createdAt: existing?.createdAt,
  });

  routesByTenant.set(next.tenantId, next);
  void persistSnapshot();

  return next;
}

export function resolveTenantBackendUrl(tenantId?: string | null): string {
  const normalizedTenantId =
    typeof tenantId === 'string' && tenantId.trim() ? tenantId.trim() : null;
  if (!normalizedTenantId) return loadFallbackBackendUrl();

  const record = routesByTenant.get(normalizedTenantId);
  return record?.backendUrl || loadFallbackBackendUrl();
}
