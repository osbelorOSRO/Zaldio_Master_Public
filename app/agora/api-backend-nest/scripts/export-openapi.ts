import 'reflect-metadata';

import * as crypto from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { OpenAPIObject } from '@nestjs/swagger';
import { createSwaggerDocument } from '../src/bootstrap/configure-swagger';
import { VAULT_GATEWAY } from '../src/auth/interfaces/vault-gateway.interface';

type AppRole = 'tenant' | 'master';

type ExportedSpec = {
  role: AppRole;
  fileBase: string;
  document: OpenAPIObject;
};

function resolveOutputDir(): string {
  const arg = process.argv.find((value) => value.startsWith('--output-dir='));
  if (arg) return arg.slice('--output-dir='.length);
  return join(process.cwd(), '../../../docs-internal/activos/openapi');
}

function buildVaultMock() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return {
    getSecretKey: async (path: string) =>
      path.includes('private') ? privateKey : publicKey,
    getSecretField: async () => '',
  };
}

async function createApp(role: AppRole): Promise<NestExpressApplication> {
  const vaultMock = buildVaultMock();

  if (role === 'master') {
    const { MasterAppModule } = await import('../src/master/master-app.module');
    const moduleRef = await Test.createTestingModule({
      imports: [MasterAppModule],
    })
      .overrideProvider(VAULT_GATEWAY)
      .useValue(vaultMock)
      .compile();
    return moduleRef.createNestApplication<NestExpressApplication>({
      logger: false,
    });
  }

  const { AppModule } = await import('../src/app.module');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(VAULT_GATEWAY)
    .useValue(vaultMock)
    .compile();
  return moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
    rawBody: true,
  });
}

function summarizeSecuritySchemes(document: OpenAPIObject): string[] {
  return Object.keys(document.components?.securitySchemes ?? {}).sort();
}

function summarizeTags(document: OpenAPIObject): string[] {
  const tags = new Set<string>();

  for (const operations of Object.values(document.paths ?? {})) {
    for (const operation of Object.values(operations ?? {})) {
      if (!operation || typeof operation !== 'object') continue;
      const taggedOperation = operation as { tags?: string[] };
      for (const tag of taggedOperation.tags ?? []) tags.add(tag);
    }
  }

  for (const tag of document.tags ?? []) {
    if (tag.name) tags.add(tag.name);
  }

  return [...tags].sort((a, b) => a.localeCompare(b));
}

function buildSummaryMarkdown(fileBase: string, document: OpenAPIObject): string {
  const paths = Object.keys(document.paths ?? {}).sort();
  const tags = summarizeTags(document);
  const securitySchemes = summarizeSecuritySchemes(document);
  const generatedAt = new Date().toISOString();

  return [
    `# ${document.info.title} — Summary`,
    '',
    `- Generated at: \`${generatedAt}\``,
    `- Source file: \`${fileBase}.json\``,
    `- OpenAPI version: \`${document.openapi}\``,
    `- API version: \`${document.info.version}\``,
    `- Paths: **${paths.length}**`,
    `- Tags: **${tags.length}**`,
    `- Security schemes: ${securitySchemes.length ? securitySchemes.map((value) => `\`${value}\``).join(', ') : 'none'}`,
    '',
    '## Description',
    '',
    document.info.description || 'No description.',
    '',
    '## Tags',
    '',
    ...(tags.length ? tags.map((tag) => `- ${tag}`) : ['- none']),
    '',
    '## Paths',
    '',
    ...(paths.length ? paths.map((path) => `- \`${path}\``) : ['- none']),
    '',
  ].join('\n');
}

function buildIndexMarkdown(specs: ExportedSpec[]): string {
  const generatedAt = new Date().toISOString();
  const lines = [
    '# OpenAPI Export Index',
    '',
    `Generated at: \`${generatedAt}\``,
    '',
    'This directory is generated from the Nest backend and is the canonical machine-readable API contract export for agents and CI artifacts.',
    '',
  ];

  for (const spec of specs) {
    const pathCount = Object.keys(spec.document.paths ?? {}).length;
    const tags = summarizeTags(spec.document);
    lines.push(`## ${spec.document.info.title}`);
    lines.push('');
    lines.push(`- Role: \`${spec.role}\``);
    lines.push(`- JSON: \`${spec.fileBase}.json\``);
    lines.push(`- Summary: \`${spec.fileBase}.summary.md\``);
    lines.push(`- Paths: **${pathCount}**`);
    lines.push(`- Tags: ${tags.length ? tags.join(', ') : 'none'}`);
    lines.push('');
  }

  lines.push('## OpenClaw');
  lines.push('');
  lines.push('For OpenClaw, sync this directory into the gateway workspace so the agent can consume both the JSON contract and the generated summaries without needing the repo mounted.');
  lines.push('');

  return lines.join('\n');
}

async function exportSpec(role: AppRole, outputDir: string): Promise<ExportedSpec> {
  const app = await createApp(role);
  // No llamamos app.init() — los decoradores Swagger se leen del metadata
  // en tiempo de compilación del módulo, sin necesidad de inicializar servicios.
  const document = createSwaggerDocument(app, role);
  const fileBase = role === 'tenant' ? 'tenant-openapi' : 'master-openapi';
  await writeFile(
    join(outputDir, `${fileBase}.json`),
    `${JSON.stringify(document, null, 2)}\n`,
    'utf8',
  );
  await writeFile(
    join(outputDir, `${fileBase}.summary.md`),
    buildSummaryMarkdown(fileBase, document),
    'utf8',
  );
  // No llamamos app.close() — process.exit(0) en main() termina el proceso
  // directamente; intentar close() sin app.init() previo causa error en ioredis.
  return { role, fileBase, document };
}

async function main(): Promise<void> {
  const outputDir = resolveOutputDir();
  await mkdir(outputDir, { recursive: true });

  const exported = [];
  exported.push(await exportSpec('tenant', outputDir));
  exported.push(await exportSpec('master', outputDir));

  await writeFile(
    join(outputDir, 'README.md'),
    buildIndexMarkdown(exported),
    'utf8',
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('OpenAPI export failed', error);
    process.exit(1);
  });
