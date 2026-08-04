#!/usr/bin/env node
/**
 * Auditoria mecanica de las reglas definidas en
 * docs-internal/activos/PLAN_GOBIERNO_ARQUITECTURA_FRONTEND.md
 *
 * No falla el proceso todavia (exit code 0 siempre): el plan esta en fase de
 * diagnostico, no de enforcement. Cuando ARCHITECTURE.md fije umbrales
 * oficiales, este script debe empezar a devolver exit 1 en los checks "fail".
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(__dirname, "..", "src");
const TEST_DIR = path.join(SRC, "test");

const PAGE_LINE_THRESHOLD = 400;
const HOOK_LINE_THRESHOLD = 250;
const REGISTRY_LINE_THRESHOLD = 200;

/** @type {{level: "FAIL"|"WARN"|"INFO", area: string, check: string, detail: string}[]} */
const results = [];

function record(level, area, check, detail) {
  results.push({ level, area, check, detail });
}

function walk(dir, filter, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, filter, acc);
    else if (filter(full)) acc.push(full);
  }
  return acc;
}

function rel(p) {
  return path.relative(path.join(__dirname, ".."), p);
}

const isTsLike = (f) => /\.(ts|tsx)$/.test(f) && !f.endsWith(".d.ts");
const isTestFile = (f) => /\.test\.(ts|tsx)$/.test(f) || f.includes(`${path.sep}test${path.sep}`);
const isSpecOrTestFile = (f) => /\.(test|spec)\.(ts|tsx)$/.test(f);

const allSourceFiles = walk(SRC, isTsLike).filter((f) => !isTestFile(f));

// ---------------------------------------------------------------------------
// Area 1 — Rutas
// ---------------------------------------------------------------------------
{
  const registryPath = path.join(SRC, "routing", "registry.ts");
  const routeComponentsCandidates = ["route-components.ts", "route-components.tsx"]
    .map((f) => path.join(SRC, "routing", f))
    .filter((p) => fs.existsSync(p));
  const routeComponentsPath = routeComponentsCandidates[0];
  const registryText = fs.readFileSync(registryPath, "utf8");
  const routeComponentsText = fs.readFileSync(routeComponentsPath, "utf8");

  const lineCount = registryText.split("\n").length;
  if (lineCount > REGISTRY_LINE_THRESHOLD) {
    record(
      "FAIL",
      "Area 1 — Rutas",
      "registry.ts por debajo del umbral tras el split",
      `registry.ts tiene ${lineCount} lineas (umbral ${REGISTRY_LINE_THRESHOLD}). El split en routes.*.ts (Area 1) todavia no se hizo.`,
    );
  }

  // Las rutas viven en registry.ts (mientras no exista el split) o en
  // routes.*.ts (una vez hecho el split, ver ARCHITECTURE.md Area 1).
  // registry.ts se lee siempre igual: si ya es un agregador puro, sus
  // `path:` inline (si los hay) se suman a las de routes.*.ts sin duplicar
  // nada porque el agregador no vuelve a declarar objetos de ruta.
  const routeFiles = walk(path.join(SRC, "routing"), (f) => /routes\..*\.ts$/.test(f));
  const routesSourceText = [registryText, ...routeFiles.map((f) => fs.readFileSync(f, "utf8"))].join("\n");

  // Parseo linea a linea: cada bloque de ruta empieza en una linea `path: "...",`
  const lines = routesSourceText.split("\n");
  const routes = [];
  let current = null;
  for (const line of lines) {
    const pathMatch = line.match(/^\s*path:\s*"([^"]*)"/);
    if (pathMatch) {
      if (current) routes.push(current);
      current = { path: pathMatch[1], scope: null, legacy: null, navSlot: null, navIcon: null, navLabel: null, feature: null, permission: null };
      continue;
    }
    if (!current) continue;
    const scopeMatch = line.match(/^\s*scope:\s*"([^"]*)"/);
    if (scopeMatch) current.scope = scopeMatch[1];
    const legacyMatch = line.match(/^\s*legacy:\s*(true|false)/);
    if (legacyMatch) current.legacy = legacyMatch[1] === "true";
    const accessMatch = line.match(/^\s*access:\s*\{([^}]*)\}/);
    if (accessMatch) {
      const body = accessMatch[1];
      const featureMatch = body.match(/feature:\s*(null|"[^"]*")/);
      const permissionMatch = body.match(/permission:\s*(null|"[^"]*"|\[[^\]]*\])/);
      current.feature = featureMatch ? featureMatch[1] : null;
      current.permission = permissionMatch ? permissionMatch[1] : null;
    }
    const navMatch = line.match(/^\s*nav:\s*\{([^}]*)\}/);
    if (navMatch) {
      const body = navMatch[1];
      const slotMatch = body.match(/slot:\s*"([^"]*)"/);
      const iconMatch = body.match(/icon:\s*(null|\w+)/);
      const labelMatch = body.match(/label:\s*(null|"[^"]*")/);
      current.navSlot = slotMatch ? slotMatch[1] : null;
      current.navIcon = iconMatch ? iconMatch[1] : null;
      current.navLabel = labelMatch ? labelMatch[1] : null;
    }
  }
  if (current) routes.push(current);

  // path duplicado
  const byPath = new Map();
  for (const r of routes) {
    byPath.set(r.path, (byPath.get(r.path) ?? 0) + 1);
  }
  const dupes = [...byPath.entries()].filter(([, count]) => count > 1);
  if (dupes.length > 0) {
    record(
      "FAIL",
      "Area 1 — Rutas",
      "path duplicado",
      `Paths repetidos en ROUTES: ${dupes.map(([p, c]) => `${p} (x${c})`).join(", ")}`,
    );
  }

  // componente asociado a ruta activa
  const componentKeys = new Set(
    [...routeComponentsText.matchAll(/^\s*"([^"]+)":\s*\w+,/gm)].map((m) => m[1]),
  );
  const activeWithoutComponent = routes.filter((r) => !r.legacy && !componentKeys.has(r.path));
  if (activeWithoutComponent.length > 0) {
    record(
      "FAIL",
      "Area 1 — Rutas",
      "ruta activa con componente asociado",
      `Rutas activas sin entrada en routeComponents: ${activeWithoutComponent.map((r) => r.path).join(", ")}`,
    );
  }

  // ruta visible con label/icon
  const visibleWithoutLabelOrIcon = routes.filter(
    (r) => r.navSlot && r.navSlot !== "hidden" && (r.navLabel === "null" || r.navIcon === "null"),
  );
  if (visibleWithoutLabelOrIcon.length > 0) {
    record(
      "FAIL",
      "Area 1 — Rutas",
      "ruta visible con label/icon",
      `Rutas con nav.slot visible pero label/icon null: ${visibleWithoutLabelOrIcon.map((r) => r.path).join(", ")}`,
    );
  }

  // ruta protegida (no publica, no legacy) sin feature ni permission — informativo,
  // requiere criterio humano para decidir si es apertura intencional.
  const unprotected = routes.filter(
    (r) => !r.legacy && r.scope !== "public" && r.feature === "null" && r.permission === "null",
  );
  if (unprotected.length > 0) {
    record(
      "INFO",
      "Area 1 — Rutas",
      "ruta protegida con access (revision humana)",
      `Rutas tenant/master sin feature ni permission explicito (puede ser apertura intencional, ej. home): ${unprotected.map((r) => r.path).join(", ")}`,
    );
  }

  record(
    "INFO",
    "Area 1 — Rutas",
    "inventario",
    `${routes.length} rutas totales (${routes.filter((r) => r.legacy).length} legacy).`,
  );
}

// ---------------------------------------------------------------------------
// Area 2 — HTTP y contratos
// ---------------------------------------------------------------------------
{
  const fetchJsonPath = path.join(SRC, "lib", "fetchJson.ts");
  const apiClientPath = path.join(SRC, "lib", "apiClient.ts");

  const directFetch = [];
  for (const file of allSourceFiles) {
    if (file === fetchJsonPath) continue;
    const text = fs.readFileSync(file, "utf8");
    const matches = [...text.matchAll(/\bfetch\(/g)];
    if (matches.length > 0) {
      const lineNumbers = matches.map((m) => text.slice(0, m.index).split("\n").length);
      directFetch.push(`${rel(file)}:${lineNumbers.join(",")}`);
    }
  }
  if (directFetch.length > 0) {
    record(
      "FAIL",
      "Area 2 — HTTP",
      "fetch( aparece fuera de la interfaz HTTP oficial",
      `${directFetch.length} archivos usan fetch() directo en vez de apiClient/fetchJson:\n    - ${directFetch.join("\n    - ")}`,
    );
  }

  const axiosOutside = [];
  for (const file of allSourceFiles) {
    if (file === apiClientPath) continue;
    const text = fs.readFileSync(file, "utf8");
    if (/from\s+["']axios["']/.test(text)) axiosOutside.push(rel(file));
  }
  if (axiosOutside.length > 0) {
    record(
      "FAIL",
      "Area 2 — HTTP",
      "axios se consume solo a traves de apiClient",
      `Imports directos de axios fuera de apiClient.ts: ${axiosOutside.join(", ")}`,
    );
  } else {
    record("INFO", "Area 2 — HTTP", "axios se consume solo a traves de apiClient", "OK — sin imports directos de axios fuera de apiClient.ts.");
  }

  const redundantAuthHeaders = [];
  for (const file of allSourceFiles) {
    const text = fs.readFileSync(file, "utf8");
    const usesApiClient = /from\s+["'].*\/apiClient["']/.test(text) || /apiClient\.(get|post|put|patch|delete)/.test(text);
    const usesGetAuthHeaders = /getAuthHeaders\(/.test(text);
    if (usesApiClient && usesGetAuthHeaders) redundantAuthHeaders.push(rel(file));
  }
  if (redundantAuthHeaders.length > 0) {
    record(
      "WARN",
      "Area 2 — HTTP",
      "uso redundante de getAuthHeaders con apiClient",
      `Archivos que mezclan apiClient (cookie de sesion) con getAuthHeaders: ${redundantAuthHeaders.join(", ")}`,
    );
  }

  const fetchJsonUsers = [];
  for (const file of allSourceFiles) {
    if (file === fetchJsonPath) continue;
    const text = fs.readFileSync(file, "utf8");
    if (/fetchJson\(/.test(text)) fetchJsonUsers.push(rel(file));
  }
  if (fetchJsonUsers.length > 0) {
    record(
      "WARN",
      "Area 2 — HTTP",
      "fetchJson en vez de apiClient",
      `apiClient es la interfaz HTTP oficial (ver ARCHITECTURE.md Area 2); fetchJson queda solo para casos que necesiten la Response nativa (ej. responseType: "blob"). Archivos que todavia usan fetchJson sin esa razon: ${fetchJsonUsers.join(", ")}`,
    );
  }

  const getAuthHeadersUsers = allSourceFiles.filter((f) => /getAuthHeaders\(/.test(fs.readFileSync(f, "utf8")));
  record(
    "INFO",
    "Area 2 — HTTP",
    "inventario getAuthHeaders",
    `${getAuthHeadersUsers.length} archivos siguen construyendo headers manualmente con getAuthHeaders en vez de depender solo de la cookie httpOnly + apiClient/fetchJson.`,
  );
}

// ---------------------------------------------------------------------------
// Area 3 — Server state manual vs React Query
// ---------------------------------------------------------------------------
{
  const modulesDir = path.join(SRC, "modules");
  const moduleFiles = walk(modulesDir, isTsLike).filter((f) => !isTestFile(f));

  const usesQuery = moduleFiles.filter((f) => /use(Query|Mutation|InfiniteQuery)\(/.test(fs.readFileSync(f, "utf8")));
  const manualServerState = moduleFiles.filter((f) => {
    const text = fs.readFileSync(f, "utf8");
    return /useEffect\(/.test(text) && /setLoading|setIsLoading/.test(text);
  });

  record(
    "INFO",
    "Area 3 — Server state",
    "adopcion React Query vs patron manual",
    `${usesQuery.length} archivos usan React Query; ${manualServerState.length} archivos todavia implementan fetch+loading manual (useEffect + setLoading/setIsLoading):\n    - ${manualServerState.map(rel).join("\n    - ")}`,
  );
}

// ---------------------------------------------------------------------------
// Area 4 — Pages y hooks grandes
// ---------------------------------------------------------------------------
{
  const bigPages = [];
  const bigHooks = [];
  for (const file of allSourceFiles) {
    const lineCount = fs.readFileSync(file, "utf8").split("\n").length;
    const relPath = rel(file);
    if (/Page\.tsx?$/.test(file) && lineCount > PAGE_LINE_THRESHOLD) {
      bigPages.push(`${relPath} (${lineCount} lineas)`);
    }
    if (/[/\\]hooks[/\\]/.test(file) && lineCount > HOOK_LINE_THRESHOLD) {
      bigHooks.push(`${relPath} (${lineCount} lineas)`);
    }
  }
  if (bigPages.length > 0) {
    record(
      "WARN",
      "Area 4 — Pages/hooks",
      `page mayor a ${PAGE_LINE_THRESHOLD} lineas`,
      `${bigPages.length} pages superan el umbral:\n    - ${bigPages.join("\n    - ")}`,
    );
  }
  if (bigHooks.length > 0) {
    record(
      "WARN",
      "Area 4 — Pages/hooks",
      `hook mayor a ${HOOK_LINE_THRESHOLD} lineas`,
      `${bigHooks.length} hooks superan el umbral:\n    - ${bigHooks.join("\n    - ")}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Area 6 — Permisos dispersos
// ---------------------------------------------------------------------------
{
  const scattered = [];
  for (const file of allSourceFiles) {
    if (file.endsWith("ProtectedRoute.tsx")) continue;
    const text = fs.readFileSync(file, "utf8");
    if (/\.permisos\??\.includes\(|\.permisos\??\[/.test(text)) scattered.push(rel(file));
  }
  if (scattered.length > 0) {
    record(
      "WARN",
      "Area 6 — Permisos",
      "checks de permisos reconstruidos fuera de una capa comun",
      `Archivos que leen user.permisos directamente en vez de una capa hasPermission/hasFeature: ${scattered.join(", ")}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Area 7 — Realtime
// ---------------------------------------------------------------------------
{
  const socketUsage = [];
  for (const file of allSourceFiles) {
    if (/[/\\]realtime[/\\]/.test(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    if (/socket\.on\(|\.on\("[a-zA-Z:_-]+",/.test(text) && /socket/i.test(text)) socketUsage.push(rel(file));
  }
  if (socketUsage.length > 0) {
    record(
      "INFO",
      "Area 7 — Realtime",
      "listeners de socket fuera de un adapter modules/*/realtime/",
      `Archivos que suscriben eventos de socket directamente (sin adapter tipado por dominio): ${socketUsage.join(", ")}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Area 9 — Testing
// ---------------------------------------------------------------------------
{
  const testFiles = walk(SRC, isSpecOrTestFile);
  const misplaced = testFiles.filter((f) => !f.startsWith(`${TEST_DIR}${path.sep}`));
  const specFiles = testFiles.filter((f) => /\.spec\.(ts|tsx)$/.test(f));
  const requiredContractTests = [
    ["src/test/routing.contract.test.ts", "Area 1 rutas"],
    ["src/test/access.test.ts", "Area 6 permisos"],
    ["src/test/realtimeAdapters.test.ts", "Area 7 realtime"],
    ["src/test/uiStates.test.tsx", "Area 8 estados UI"],
  ];
  const missingContractTests = requiredContractTests.filter(([file]) => !fs.existsSync(path.join(__dirname, "..", file)));

  if (misplaced.length > 0) {
    record(
      "FAIL",
      "Area 9 — Testing",
      "tests en carpeta canonica",
      `Tests fuera de src/test/: ${misplaced.map(rel).join(", ")}`,
    );
  }

  if (specFiles.length > 0) {
    record(
      "FAIL",
      "Area 9 — Testing",
      "nombre de test canonico",
      `Archivos con sufijo .spec.*; usar *.test.ts(x): ${specFiles.map(rel).join(", ")}`,
    );
  }

  if (missingContractTests.length > 0) {
    record(
      "FAIL",
      "Area 9 — Testing",
      "interfaces oficiales con test de contrato",
      `Tests de contrato faltantes: ${missingContractTests.map(([file, area]) => `${file} (${area})`).join(", ")}`,
    );
  }

  record(
    "INFO",
    "Area 9 — Testing",
    "inventario",
    `${testFiles.length} archivos *.test.ts(x) en src/test/. Tests de contrato presentes: ${requiredContractTests.map(([file]) => file).join(", ")}.`,
  );
}

// ---------------------------------------------------------------------------
// Reporte
// ---------------------------------------------------------------------------
const order = { FAIL: 0, WARN: 1, INFO: 2 };
results.sort((a, b) => order[a.level] - order[b.level]);

const counts = { FAIL: 0, WARN: 0, INFO: 0 };
for (const r of results) counts[r.level]++;

console.log("=".repeat(78));
console.log("AUDITORIA DE ARQUITECTURA FRONTEND — PLAN_GOBIERNO_ARQUITECTURA_FRONTEND.md");
console.log("=".repeat(78));
for (const r of results) {
  console.log(`\n[${r.level}] ${r.area} — ${r.check}`);
  console.log(`  ${r.detail}`);
}
console.log("\n" + "=".repeat(78));
console.log(`Resumen: ${counts.FAIL} FAIL · ${counts.WARN} WARN · ${counts.INFO} INFO`);
console.log("=".repeat(78));

// Fase de diagnostico: no rompe el build todavia. Cuando ARCHITECTURE.md fije
// los umbrales oficiales, cambiar a `process.exit(counts.FAIL > 0 ? 1 : 0)`.
process.exit(0);
