import path from 'node:path';
import { AREA_CODES } from '../shared/config.mjs';
import { fileExists, readText, rel } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[12];

export async function check(ctx) {
  const findings = [];
  const packagePath = path.join(ctx.rootDir, 'package.json');
  const packageText = await readText(packagePath);
  if (!/"architecture:check"\s*:/.test(packageText)) {
    findings.push(
      finding({
        area: AREA,
        code: 'missing-architecture-check-script',
        severity: 'warn',
        message: 'package.json no expone npm run architecture:check.',
        file: rel(ctx.rootDir, packagePath),
        fix: 'Agregar script hacia scripts/architecture-checks/check-architecture.mjs.',
      }),
    );
  }
  const runnerPath = path.join(ctx.rootDir, 'scripts/architecture-checks/check-architecture.mjs');
  if (!(await fileExists(runnerPath))) {
    findings.push(
      finding({
        area: AREA,
        code: 'missing-architecture-runner',
        severity: 'fail',
        message: 'Runner de arquitectura no existe.',
        file: rel(ctx.rootDir, runnerPath),
      }),
    );
  }
  return findings;
}
