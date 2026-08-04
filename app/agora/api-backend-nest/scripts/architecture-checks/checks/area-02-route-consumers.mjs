import fs from 'node:fs/promises';
import path from 'node:path';
import { AREA_CODES } from '../shared/config.mjs';
import { extractRoutes } from '../shared/route-inventory.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[2];
const MANIFEST_PATH = 'architecture-manifests/routes-by-consumer.json';
const VALID_CONSUMERS = new Set([
  'panel-tenant',
  'panel-master',
  'n8n',
  'n8n-rag',
  'simplifica-service',
  'precheck-service',
  'meta',
  'infra',
  'internal-baileys',
  'internal-fca',
  'legacy',
]);
const VALID_POLICIES = new Set(['coordinated-rollout', 'frozen-coordinated', 'public-exception']);

function sameList(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function expectedGuards(consumer) {
  return {
    'panel-tenant': ['PanelJwtAuthGuard'],
    'panel-master': ['MasterPanelJwtAuthGuard'],
    n8n: ['N8nAuthGuard'],
    'n8n-rag': ['N8nAuthGuard'],
    'simplifica-service': ['SimplificaAuthGuard'],
    'precheck-service': ['PrecheckWebhookHmacGuard'],
    'internal-baileys': ['BaileysInternalTokenGuard'],
    'internal-fca': ['FcaInternalTokenGuard'],
  }[consumer];
}

export async function check(ctx) {
  const findings = [];
  const manifestPath = path.join(ctx.rootDir, MANIFEST_PATH);
  let manifest;
  try {
    manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  } catch {
    return [
      finding({
        area: AREA,
        code: 'route-manifest-missing-or-invalid',
        severity: 'fail',
        message: 'No existe un manifiesto valido de rutas por consumidor.',
        file: MANIFEST_PATH,
        fix: 'Generar y revisar el manifiesto con node scripts/architecture-checks/generate-route-manifest.mjs.',
      }),
    ];
  }
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.routes)) {
    return [
      finding({
        area: AREA,
        code: 'route-manifest-invalid-schema',
        severity: 'fail',
        message: 'El manifiesto de rutas no tiene el schemaVersion o arreglo routes esperado.',
        file: MANIFEST_PATH,
      }),
    ];
  }

  const sourceRoutes = await extractRoutes(ctx);
  const sourceById = new Map(sourceRoutes.map((route) => [route.id, route]));
  const manifestById = new Map();
  for (const route of manifest.routes) {
    if (manifestById.has(route.id)) {
      findings.push(
        finding({
          area: AREA,
          code: 'route-manifest-duplicate-id',
          severity: 'fail',
          message: `La operacion ${route.id} esta repetida en el manifiesto.`,
          file: MANIFEST_PATH,
        }),
      );
      continue;
    }
    manifestById.set(route.id, route);
    if (!VALID_CONSUMERS.has(route.consumer) || !VALID_POLICIES.has(route.policy) || !route.owner) {
      findings.push(
        finding({
          area: AREA,
          code: 'route-manifest-unclassified',
          severity: 'fail',
          message: `La operacion ${route.id} no tiene consumidor, politica u owner validos.`,
          file: MANIFEST_PATH,
          fix: 'Clasificar la operacion con consumidor, politica de cambio y owner operativo.',
        }),
      );
    }
    if (route.policy === 'public-exception' && !route.publicException) {
      findings.push(
        finding({
          area: AREA,
          code: 'public-route-without-exception',
          severity: 'fail',
          message: `La operacion publica ${route.id} no documenta su excepcion.`,
          file: MANIFEST_PATH,
        }),
      );
    }
    if (route.policy !== 'public-exception' && route.publicException) {
      findings.push(
        finding({
          area: AREA,
          code: 'public-exception-without-public-policy',
          severity: 'fail',
          message: `La operacion ${route.id} declara una excepcion publica sin politica public-exception.`,
          file: MANIFEST_PATH,
        }),
      );
    }
    const guards = expectedGuards(route.consumer);
    if (
      guards &&
      !guards.some((guard) => route.guards?.includes(guard)) &&
      route.policy !== 'public-exception'
    ) {
      findings.push(
        finding({
          area: AREA,
          code: 'route-manifest-guard-mismatch',
          severity: 'fail',
          message: `La clasificacion ${route.consumer} de ${route.id} no declara un guard valido (${guards.join(', ')}).`,
          file: MANIFEST_PATH,
        }),
      );
    }
  }

  for (const route of sourceRoutes) {
    const declared = manifestById.get(route.id);
    if (!declared) {
      findings.push(
        finding({
          area: AREA,
          code: 'route-not-in-manifest',
          severity: 'fail',
          message: `Operacion nueva sin consumidor declarado: ${route.verb} ${route.path}.`,
          file: route.file,
          fix: 'Agregar la operacion al manifiesto y clasificar consumidor, politica y owner.',
        }),
      );
      continue;
    }
    if (declared.verb !== route.verb || declared.path !== route.path || !sameList(declared.guards ?? [], route.guards)) {
      findings.push(
        finding({
          area: AREA,
          code: 'route-contract-drift',
          severity: declared.policy === 'frozen-coordinated' ? 'fail' : 'warn',
          message: `Contrato de ruta distinto al manifiesto: ${route.id}.`,
          file: route.file,
          fix: 'Actualizar mediante el proceso de cambio definido por la politica de la ruta.',
        }),
      );
    }
  }
  for (const route of manifest.routes) {
    if (!sourceById.has(route.id)) {
      findings.push(
        finding({
          area: AREA,
          code: 'manifest-route-missing-in-source',
          severity: route.policy === 'frozen-coordinated' ? 'fail' : 'warn',
          message: `Operacion declarada ya no existe en codigo: ${route.id}.`,
          file: MANIFEST_PATH,
          fix: 'Restaurar la ruta o registrar su retiro mediante el proceso de deprecacion.',
        }),
      );
    }
  }
  return findings;
}
