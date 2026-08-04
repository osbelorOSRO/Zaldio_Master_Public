import { AREA_CODES } from '../shared/config.mjs';
import { findMatches, lineNumberForIndex, readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[8];

export async function check(ctx) {
  const findings = [];
  const files = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter(
    (file) => !file.endsWith('.spec.ts') && !file.includes('/generated/'),
  );
  for (const file of files) {
    const r = rel(ctx.rootDir, file);
    const text = await readText(file);
    const isBullFile = /from ['"]bullmq['"]|@Processor\s*\(|@InjectQueue\s*\(|QueueEvents/.test(
      text,
    );
    for (const match of findMatches(text, /Job<any>/g)) {
      findings.push(
        finding({
          area: AREA,
          code: 'job-any-payload',
          severity: 'fail',
          message: 'Job<any> detectado; payload de job debe tiparse o justificarse.',
          file: r,
          line: lineNumberForIndex(text, match.index),
          fix: 'Crear tipo/DTO de payload o registrar deuda de contrato asincronico.',
        }),
      );
    }
    if (!isBullFile) continue;
    for (const match of findMatches(text, /\.add\s*\(/g)) {
      const snippet = text.slice(match.index, match.index + 500);
      if (!/jobId\s*:/.test(snippet)) {
        findings.push(
          finding({
            area: AREA,
            code: 'queue-add-without-jobid',
            severity: 'fail',
            message: 'Queue.add() sin jobId cercano; revisar idempotencia.',
            file: r,
            line: lineNumberForIndex(text, match.index),
            fix: 'Agregar jobId cuando exista identificador natural o documentar por que no aplica.',
          }),
        );
      }
    }
  }
  return findings;
}
