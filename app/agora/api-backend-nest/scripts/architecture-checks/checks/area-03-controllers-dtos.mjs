import { AREA_CODES } from '../shared/config.mjs';
import { findMatches, lineNumberForIndex, readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[3];

export async function check(ctx) {
  const findings = [];
  const files = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter((f) =>
    f.endsWith('.controller.ts'),
  );
  for (const file of files) {
    const text = await readText(file);
    if (/PrismaService|\$queryRaw|\$executeRaw/.test(text)) {
      findings.push(
        finding({
          area: AREA,
          code: 'controller-persistence-access',
          severity: 'fail',
          message: 'Controller accede a Prisma/SQL.',
          file: rel(ctx.rootDir, file),
          fix: 'Mover persistencia a service/repository.',
        }),
      );
    }
    for (const match of findMatches(text, /@Body\s*\(\s*\)\s+[a-zA-Z0-9_]+\s*:\s*(Record<|Partial<|\{)/g)) {
      findings.push(
        finding({
          area: AREA,
          code: 'body-without-dto-class',
          severity: 'fail',
          message: '@Body() usa tipo inline/Record/Partial; revisar si requiere DTO clase.',
          file: rel(ctx.rootDir, file),
          line: lineNumberForIndex(text, match.index),
          fix: 'Usar DTO class validable o registrar excepcion por consumidor externo.',
        }),
      );
    }
  }
  return findings;
}
