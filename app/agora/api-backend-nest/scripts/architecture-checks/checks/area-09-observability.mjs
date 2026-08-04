import { AREA_CODES } from '../shared/config.mjs';
import { findMatches, lineNumberForIndex, readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[9];

export async function check(ctx) {
  const findings = [];
  const files = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter(
    (file) => !file.endsWith('.spec.ts') && !file.includes('/generated/'),
  );
  for (const file of files) {
    const r = rel(ctx.rootDir, file);
    const text = await readText(file);
    if (r.endsWith('.controller.ts') && /api\/panel/.test(text) && !/TransformInterceptor/.test(text)) {
      findings.push(
        finding({
          area: AREA,
          code: 'panel-controller-without-envelope',
          severity: 'fail',
          message: 'Controller panel sin TransformInterceptor visible.',
          file: r,
          fix: 'Aplicar envelope o registrar excepcion por consumidor.',
        }),
      );
    }
    for (const match of findMatches(text, /console\.log|console\.error/g)) {
      if (r !== 'src/tracing.ts') {
        findings.push(
          finding({
            area: AREA,
            code: 'console-log-detected',
            severity: 'fail',
            message: 'console.* detectado fuera de tracing.',
            file: r,
            line: lineNumberForIndex(text, match.index),
            fix: 'Usar Logger/pino o documentar excepcion de bootstrap.',
          }),
        );
      }
    }
    // Solo mira lo que efectivamente se interpola (${...}) dentro de la
    // llamada al logger, no el texto/prosa del mensaje. Evita falsos
    // positivos por palabras como "secreto" (español) o nombres de env var
    // mencionados en el mensaje sin interpolar ningun valor sensible.
    // Usa un snippet de longitud fija (no [^)]*) porque el propio mensaje
    // puede contener parentesis literales en prosa (ej: "(autogenerado,
    // valido 24h)"), que cortarian el alcance de una clase [^)] antes de
    // llegar a la interpolacion real.
    const sensitiveInterpolation =
      /\$\{[^}]*(authorization|cookie|x-internal-token|api[-_]?key|secret|token|password)[^}]*\}/i;
    for (const match of findMatches(text, /logger\.(log|warn|error|debug)\(/gi)) {
      const snippet = text.slice(match.index, match.index + 400);
      if (sensitiveInterpolation.test(snippet)) {
        findings.push(
          finding({
            area: AREA,
            code: 'sensitive-log-risk',
            severity: 'warn',
            message: 'Log interpola una variable con nombre sensible (token/secret/password/authorization/cookie).',
            file: r,
            line: lineNumberForIndex(text, match.index),
            fix: 'Sanitizar log o remover dato sensible.',
          }),
        );
      }
    }
  }
  return findings;
}
