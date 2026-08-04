import path from 'node:path';

export function createContext(cwd = process.cwd()) {
  return {
    rootDir: cwd,
    srcDir: path.join(cwd, 'src'),
    testDir: path.join(cwd, 'test'),
    prismaDir: path.join(cwd, 'prisma'),
    scriptsDir: path.join(cwd, 'scripts'),
  };
}

export const AREA_CODES = {
  1: 'API',
  2: 'RUTAS',
  3: 'HTTP',
  4: 'SVC',
  5: 'PERSIST',
  6: 'DB',
  7: 'INT',
  8: 'JOB',
  9: 'OBS',
  10: 'AUTH',
  11: 'TEST',
  12: 'TOOL',
  13: 'CONSIST',
};

export const PUBLIC_CONTROLLER_PATTERNS = [
  'access-auth.controller.ts',
  'master-access-auth.controller.ts',
  'health.controller.ts',
  'master-health.controller.ts',
  'meta.controller.ts',
];

export const REGISTERED_RAW_SQL_EXCEPTIONS = [
  'src/database/prisma/prisma.service.ts',
  'src/master/master-prisma.service.ts',
];
