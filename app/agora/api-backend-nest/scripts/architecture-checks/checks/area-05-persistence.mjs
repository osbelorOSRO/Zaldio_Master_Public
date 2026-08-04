import { AREA_CODES, REGISTERED_RAW_SQL_EXCEPTIONS } from '../shared/config.mjs';
import { findMatches, lineNumberForIndex, readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[5];

export async function check(ctx) {
  const findings = [];
  const files = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter(
    (file) => !file.endsWith('.spec.ts') && !file.includes('/generated/'),
  );
  for (const file of files) {
    const r = rel(ctx.rootDir, file);
    const text = await readText(file);
    if (file.endsWith('.controller.ts') && /PrismaService/.test(text)) {
      findings.push(
        finding({
          area: AREA,
          code: 'prisma-in-controller',
          severity: 'fail',
          message: 'PrismaService importado/usado en controller.',
          file: r,
          fix: 'Mover acceso DB a service/repository.',
        }),
      );
    }
    const isRepository = r.includes('/repositories/') || r.endsWith('.repository.ts');
    const isRegistered = REGISTERED_RAW_SQL_EXCEPTIONS.includes(r);
    for (const match of findMatches(text, /\$queryRawUnsafe|\$executeRawUnsafe/g)) {
      if (!isRepository && !isRegistered) {
        findings.push(
          finding({
            area: AREA,
            code: 'raw-sql-outside-repository',
            severity: 'fail',
            message: 'SQL raw unsafe fuera de repository o excepcion registrada.',
            file: r,
            line: lineNumberForIndex(text, match.index),
            fix: 'Mover a repository o registrar excepcion con etapa de salida.',
          }),
        );
      }
    }
    if (/from ['"]pg['"]/.test(text) && !r.includes('src/master/') && !r.includes('src/database/')) {
      findings.push(
        finding({
          area: AREA,
          code: 'pg-outside-master-boundary',
          severity: 'fail',
          message: 'Uso directo de pg fuera de frontera master/database.',
          file: r,
          fix: 'Usar Prisma/repository o documentar ADR.',
        }),
      );
    }
  }
  return findings;
}
