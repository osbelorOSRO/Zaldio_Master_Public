import { AREA_CODES } from '../shared/config.mjs';
import { findMatches, lineNumberForIndex, readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[7];
const ALLOWED_CLIENT_BOUNDARIES = [
  'sender.service.ts',
  'meta-graph-api.service.ts',
  'websocket-notifier.service.ts',
  'master-runtime-admin.service.ts',
  'master-tenant-users.service.ts',
  'service-availability.service.ts',
  '.gateway.ts',
  '.processor.ts',
];

export async function check(ctx) {
  const findings = [];
  const files = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter(
    (file) => !file.endsWith('.spec.ts') && !file.includes('/generated/'),
  );
  for (const file of files) {
    const r = rel(ctx.rootDir, file);
    const text = await readText(file);
    const hasDirectClient = /from ['"]axios['"]|fetch\s*\(|HttpService/.test(text);
    if (!hasDirectClient) continue;
    const allowed = ALLOWED_CLIENT_BOUNDARIES.some((suffix) => r.endsWith(suffix));
    if (!allowed) {
      findings.push(
        finding({
          area: AREA,
          code: 'direct-http-client-outside-gateway',
          severity: 'fail',
          message: 'Cliente HTTP directo fuera de frontera/gateway conocida.',
          file: r,
          fix: 'Mover a gateway/client nombrado o registrar excepcion de integracion.',
        }),
      );
    }
    for (const match of findMatches(text, /Authorization:\s*`?Bearer|x-internal-token|x-api-key/g)) {
      findings.push(
        finding({
          area: AREA,
          code: 'integration-auth-header',
          severity: 'info',
          message: 'Header de autenticacion de integracion detectado; verificar redaction/owner.',
          file: r,
          line: lineNumberForIndex(text, match.index),
          fix: 'Registrar integracion con owner, timeout, secreto y shape de error.',
        }),
      );
    }
  }
  return findings;
}
