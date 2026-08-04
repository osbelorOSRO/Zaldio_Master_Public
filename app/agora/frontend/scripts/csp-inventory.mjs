// CSP style-src inventory — modo monitor con login manual.
// [ZSEC-012 Fase 7] Captura violaciones Report-Only mientras navegas, deduplica y vuelca a JSON.
// Sirve para: (1) inventario completo, (2) verificar el fix (re-correr -> debe dar 0).
//
// Uso:
//   cd app/agora/frontend
//   npm i -D playwright && npx playwright install chromium   # una sola vez
//   CSP_URL="https://agorast.zaldio.qzz.io/" node scripts/csp-inventory.mjs
//   (login manual en la ventana; navega e interactua; Ctrl+C para volcar)
//
// Env:
//   CSP_URL  -> base del panel (default dev qzz.io)
//   CSP_OUT  -> archivo de salida (default csp-violations.json en el cwd)

import { chromium } from 'playwright';
import fs from 'node:fs';

const URL = process.env.CSP_URL || 'https://agorast.zaldio.qzz.io/';
const OUT = process.env.CSP_OUT || 'csp-violations.json';

const violations = new Map();
const keyOf = (v) => `${v.directive}|${v.blockedURI}|${v.source}|${(v.sample || '').slice(0, 80)}`;

const browser = await chromium.launch({ headless: false });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true });

// Hook del evento ANTES de que corra cualquier script de la pagina (captura tambien las de carga).
await ctx.addInitScript(() => {
  window.__cspViolations = window.__cspViolations || [];
  document.addEventListener('securitypolicyviolation', (e) => {
    if (e.disposition !== 'report') return; // solo Report-Only, ignora enforcing
    window.__cspViolations.push({
      directive: e.effectiveDirective || e.violatedDirective,
      blockedURI: e.blockedURI,
      source: `${e.sourceFile}:${e.lineNumber}:${e.columnNumber}`,
      sample: e.sample,
    });
  });
});

const page = await ctx.newPage();

// Drena las violaciones de la pagina a nuestro Map cada segundo.
const timer = setInterval(async () => {
  try {
    const batch = await page.evaluate(() => {
      const x = window.__cspViolations || [];
      window.__cspViolations = [];
      return x;
    });
    for (const it of batch) {
      const k = keyOf(it);
      violations.set(k, { ...it, count: (violations.get(k)?.count || 0) + 1 });
    }
  } catch { /* navegacion en curso */ }
}, 1000);

await page.goto(URL, { waitUntil: 'domcontentloaded' });

console.log('\n──────────────────────────────────────────────');
console.log('▶ Haz LOGIN manualmente en la ventana.');
console.log('▶ Recorre TODAS las pantallas y dispara los estados dinamicos:');
console.log('    hover tooltips · redimensionar paneles · abrir modales ·');
console.log('    dashboard (charts, hover) · threads · settings/ventas/remuneraciones · tema claro/oscuro');
console.log(`▶ Al terminar: Ctrl+C  ->  vuelca el inventario a ${OUT}`);
console.log('──────────────────────────────────────────────\n');

async function dump() {
  clearInterval(timer);
  const arr = [...violations.values()].sort((a, b) => b.count - a.count);
  fs.writeFileSync(OUT, JSON.stringify(arr, null, 2));
  console.log(`\n✔ ${arr.length} violaciones unicas -> ${OUT}`);
  console.table(
    arr.map((v) => ({
      directive: v.directive,
      source: v.source,
      count: v.count,
      sample: (v.sample || '').slice(0, 40),
    })),
  );
  await browser.close().catch(() => {});
  process.exit(0);
}

process.on('SIGINT', dump);
