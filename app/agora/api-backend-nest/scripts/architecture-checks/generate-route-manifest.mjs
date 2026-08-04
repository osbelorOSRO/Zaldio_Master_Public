#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { createContext } from './shared/config.mjs';
import { extractRoutes, inferRouteGovernance } from './shared/route-inventory.mjs';

const context = createContext();
const routes = (await extractRoutes(context)).map((route) => ({
  ...route,
  ...inferRouteGovernance(route),
}));
const manifest = {
  schemaVersion: 1,
  description: 'Contrato versionado de rutas HTTP, consumidores y politica de cambio.',
  routes,
};
const target = path.join(context.rootDir, 'architecture-manifests', 'routes-by-consumer.json');
await fs.mkdir(path.dirname(target), { recursive: true });
await fs.writeFile(target, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`route manifest written path=${target} routes=${routes.length}`);
