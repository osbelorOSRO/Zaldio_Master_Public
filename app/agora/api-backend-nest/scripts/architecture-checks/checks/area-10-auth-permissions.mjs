import path from 'node:path';
import { AREA_CODES, PUBLIC_CONTROLLER_PATTERNS } from '../shared/config.mjs';
import { findMatches, lineNumberForIndex, readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[10];

export async function check(ctx) {
  const findings = [];
  const files = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter(
    (file) => !file.endsWith('.spec.ts') && !file.includes('/generated/'),
  );
  for (const file of files) {
    const r = rel(ctx.rootDir, file);
    const text = await readText(file);
    if (file.endsWith('.controller.ts')) {
      const base = path.basename(file);
      const publicKnown = PUBLIC_CONTROLLER_PATTERNS.includes(base);
      if (/@Controller\s*\(/.test(text) && !/@UseGuards\s*\(/.test(text) && !publicKnown) {
        findings.push(
          finding({
            area: AREA,
            code: 'controller-without-auth-classification',
            severity: 'fail',
            message: 'Controller sin guard ni categoria publica conocida.',
            file: r,
            fix: 'Declarar guard/consumer o registrar categoria publica.',
          }),
        );
      }
      if (/api\/panel/.test(text) && /@UseGuards\s*\(\s*PanelJwtAuthGuard\s*\)/.test(text)) {
        findings.push(
          finding({
            area: AREA,
            code: 'panel-jwt-without-permission-guard',
            severity: 'info',
            message: 'Ruta panel con JWT sin RequirePermissionGuard; confirmar si no requiere permiso de negocio.',
            file: r,
            fix: 'Agregar RequirePermissionGuard si la accion es privilegiada.',
          }),
        );
      }
    }
    if (file.endsWith('.service.ts')) {
      for (const match of findMatches(text, /request\.headers|req\.headers/g)) {
        findings.push(
          finding({
            area: AREA,
            code: 'auth-header-read-in-service',
            severity: 'fail',
            message: 'Service lee headers de auth/token.',
            file: r,
            line: lineNumberForIndex(text, match.index),
            fix: 'Resolver auth en guard y pasar identidad/autorizacion resuelta.',
          }),
        );
      }
    }
  }
  return findings;
}
