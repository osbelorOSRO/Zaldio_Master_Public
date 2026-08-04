import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { readText, fileExists } from './scan-files.mjs';

const NON_BASELINED_AREAS = new Set(['RUTAS']);

export function findingKey(item) {
  return [item.area, item.code, item.file ?? 'repo'].join('|');
}

export async function loadBaseline(rootDir) {
  const baselinePath = path.join(rootDir, 'architecture-baseline.json');
  if (!(await fileExists(baselinePath))) {
    return { path: baselinePath, entries: new Map(), raw: null };
  }
  const raw = JSON.parse(await readText(baselinePath));
  const entries = new Map();
  for (const entry of raw.findings ?? []) {
    const key = [entry.area, entry.code, entry.file ?? 'repo'].join('|');
    entries.set(key, entry);
  }
  return { path: baselinePath, entries, raw };
}

export function applyBaseline(findings, baseline) {
  return findings.map((item) => {
    if (NON_BASELINED_AREAS.has(item.area)) return { ...item, status: 'new' };
    const entry = baseline.entries.get(findingKey(item));
    if (!entry) return { ...item, status: 'new' };
    return {
      ...item,
      status: entry.status ?? 'known',
      baselineReason: entry.reason,
      baselineStage: entry.stage,
      baselineOwner: entry.owner,
    };
  });
}

export async function writeBaseline(rootDir, findings) {
  const baselinePath = path.join(rootDir, 'architecture-baseline.json');
  const entries = findings
    .map((item) => ({
      area: item.area,
      code: item.code,
      file: item.file ?? 'repo',
      status: item.severity === 'info' ? 'known' : 'known',
      reason: 'Baseline inicial generado desde ARCHITECTURE.md; revisar por area antes de promover a fail.',
      stage: `${item.area}-baseline`,
      owner: 'backend-architecture',
    }))
    .sort((a, b) =>
      `${a.area}|${a.code}|${a.file}`.localeCompare(
        `${b.area}|${b.code}|${b.file}`,
      ),
    );
  const unique = [];
  const seen = new Set();
  for (const entry of entries) {
    const key = [entry.area, entry.code, entry.file].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(entry);
  }
  const payload = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    policy: 'Known findings are baseline inventory, not permanent exceptions.',
    findings: unique,
  };
  await writeFile(`${baselinePath}\n`.trim(), `${JSON.stringify(payload, null, 2)}\n`);
  return { path: baselinePath, count: unique.length };
}
