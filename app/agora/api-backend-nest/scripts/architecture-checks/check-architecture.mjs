#!/usr/bin/env node
import { createContext, AREA_CODES } from './shared/config.mjs';
import { printFindings, hasBlockingFailures } from './shared/report.mjs';
import {
  applyBaseline,
  loadBaseline,
  writeBaseline,
} from './shared/baseline.mjs';
import { check as area01 } from './checks/area-01-api-versioning.mjs';
import { check as area02 } from './checks/area-02-route-consumers.mjs';
import { check as area03 } from './checks/area-03-controllers-dtos.mjs';
import { check as area04 } from './checks/area-04-services-usecases.mjs';
import { check as area05 } from './checks/area-05-persistence.mjs';
import { check as area06 } from './checks/area-06-prisma-migrate.mjs';
import { check as area07 } from './checks/area-07-integrations.mjs';
import { check as area08 } from './checks/area-08-jobs-queues.mjs';
import { check as area09 } from './checks/area-09-observability.mjs';
import { check as area10 } from './checks/area-10-auth-permissions.mjs';
import { check as area11 } from './checks/area-11-testing.mjs';
import { check as area12 } from './checks/area-12-tooling.mjs';
import { check as area13 } from './checks/area-13-consistency.mjs';

const CHECKS = [
  { area: 1, run: area01 },
  { area: 2, run: area02 },
  { area: 3, run: area03 },
  { area: 4, run: area04 },
  { area: 5, run: area05 },
  { area: 6, run: area06 },
  { area: 7, run: area07 },
  { area: 8, run: area08 },
  { area: 9, run: area09 },
  { area: 10, run: area10 },
  { area: 11, run: area11 },
  { area: 12, run: area12 },
  { area: 13, run: area13 },
];

function parseArgs(argv) {
  const options = {
    mode: 'report',
    format: 'text',
    writeBaseline: false,
    areas: new Set(CHECKS.map((c) => c.area)),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--mode') {
      options.mode = argv[++i] ?? options.mode;
      continue;
    }
    if (arg.startsWith('--mode=')) {
      options.mode = arg.slice('--mode='.length);
      continue;
    }
    if (arg === '--area' || arg === '--areas') {
      options.areas = parseAreas(argv[++i] ?? '');
      continue;
    }
    if (arg.startsWith('--area=')) {
      options.areas = parseAreas(arg.slice('--area='.length));
      continue;
    }
    if (arg === '--format') {
      options.format = argv[++i] ?? options.format;
      continue;
    }
    if (arg.startsWith('--format=')) {
      options.format = arg.slice('--format='.length);
      continue;
    }
    if (arg === '--write-baseline') {
      options.writeBaseline = true;
      continue;
    }
  }
  if (!['report', 'warn', 'fail'].includes(options.mode)) {
    throw new Error('Invalid --mode. Use report, warn or fail.');
  }
  return options;
}

function parseAreas(value) {
  const areas = new Set();
  const invalid = [];
  for (const part of value.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const area = Number(trimmed);
    if (AREA_CODES[area]) {
      areas.add(area);
      continue;
    }
    invalid.push(trimmed);
  }
  if (invalid.length > 0) {
    throw new Error(
      `Invalid --area value(s): ${invalid.join(', ')}. Valid areas: ${Object.keys(AREA_CODES).join(', ')}`,
    );
  }
  return areas.size ? areas : new Set(CHECKS.map((c) => c.area));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const context = createContext();
  const baseline = await loadBaseline(context.rootDir);
  const findings = [];
  for (const check of CHECKS) {
    if (!options.areas.has(check.area)) continue;
    findings.push(...(await check.run(context)));
  }
  if (options.writeBaseline) {
    const result = await writeBaseline(context.rootDir, findings);
    console.log(
      `architecture:check baseline written path=${result.path} entries=${result.count}`,
    );
    return;
  }
  const annotated = applyBaseline(findings, baseline);
  printFindings(annotated, options);
  if (hasBlockingFailures(annotated, options.mode)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`architecture:check error: ${error?.message ?? String(error)}`);
  process.exitCode = 2;
});
