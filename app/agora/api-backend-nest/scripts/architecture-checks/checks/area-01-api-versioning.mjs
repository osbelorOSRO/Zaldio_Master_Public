import { AREA_CODES } from '../shared/config.mjs';
import { findMatches, lineNumberForIndex, readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[1];

export async function check(ctx) {
  const findings = [];
  const files = await walkFiles(ctx.srcDir, { extensions: ['.ts'] });
  for (const file of files) {
    const text = await readText(file);
    for (const match of findMatches(text, /x-api-version|X-API-Version/gi)) {
      findings.push(
        finding({
          area: AREA,
          code: 'api-version-header-direct-read',
          severity: file.endsWith('.controller.ts') ? 'fail' : 'warn',
          message: 'Lectura/referencia directa de X-API-Version detectada.',
          file: rel(ctx.rootDir, file),
          line: lineNumberForIndex(text, match.index),
          fix: 'Resolver version en componente transversal; controllers no leen el header.',
        }),
      );
    }
    if (/enableVersioning\s*\(/.test(text)) {
      findings.push(
        finding({
          area: AREA,
          code: 'nest-global-versioning',
          severity: 'warn',
          message: 'enableVersioning() requiere verificar rutas externas congeladas.',
          file: rel(ctx.rootDir, file),
          line: lineNumberForIndex(text, text.search(/enableVersioning\s*\(/)),
          fix: 'Confirmar que no altera N8N, Meta, RAG, infra o cross-service.',
        }),
      );
    }
  }
  return findings;
}
