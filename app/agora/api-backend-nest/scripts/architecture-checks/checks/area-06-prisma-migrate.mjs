import { AREA_CODES } from '../shared/config.mjs';
import { findMatches, lineNumberForIndex, readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[6];

export async function check(ctx) {
  const findings = [];
  const files = await walkFiles(ctx.rootDir, { extensions: ['.ts', '.js', '.mjs', '.json', '.md', '.sh'] });
  for (const file of files) {
    const r = rel(ctx.rootDir, file);
    if (
      r === 'ARCHITECTURE.md' ||
      r === 'README.md' ||
      r.startsWith('scripts/architecture-checks/')
    )
      continue;
    const text = await readText(file);
    for (const match of findMatches(text, /prisma\s+db\s+push|db push/g)) {
      findings.push(
        finding({
          area: AREA,
          code: 'db-push-detected',
          severity: 'fail',
          message: 'Uso de db push detectado en archivo versionable.',
          file: r,
          line: lineNumberForIndex(text, match.index),
          fix: 'Usar Prisma Migrate.',
        }),
      );
    }
    if (/CREATE TABLE|ALTER TABLE|DROP TABLE/.test(text) && r.startsWith('src/')) {
      findings.push(
        finding({
          area: AREA,
          code: 'runtime-ddl-detected',
          severity: 'fail',
          message: 'DDL runtime fuera de excepcion principal detectado.',
          file: r,
          fix: 'Mover a migracion o registrar excepcion operacional.',
        }),
      );
    }
  }
  return findings;
}
