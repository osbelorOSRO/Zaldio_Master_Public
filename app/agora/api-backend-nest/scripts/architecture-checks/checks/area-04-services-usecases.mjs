import { AREA_CODES } from '../shared/config.mjs';
import { readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[4];

export async function check(ctx) {
  const findings = [];
  const files = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter((f) =>
    f.endsWith('.service.ts'),
  );
  for (const file of files) {
    const text = await readText(file);
    const lineCount = text.split('\n').length;
    if (lineCount > 800) {
      findings.push(
        finding({
          area: AREA,
          code: 'large-service-review',
          severity: 'info',
          message: `Service grande (${lineCount} lineas); revisar roles/metodos al tocarlo.`,
          file: rel(ctx.rootDir, file),
          fix: 'Crear method role map antes de refactorizar.',
        }),
      );
    }
    const mixesPersistence = /PrismaService|\$queryRaw|\$executeRaw/.test(text);
    const mixesHttp = /axios|fetch\s*\(|HttpService/.test(text);
    if (mixesPersistence && mixesHttp) {
      findings.push(
        finding({
          area: AREA,
          code: 'service-mixes-db-and-http',
          severity: 'fail',
          message: 'Service mezcla persistencia y cliente HTTP; requiere clasificacion.',
          file: rel(ctx.rootDir, file),
          fix: 'Separar repository/gateway/use-case o registrar excepcion.',
        }),
      );
    }
  }
  return findings;
}
