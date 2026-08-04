import fs from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
import { rel, walkFiles } from './scan-files.mjs';

const HTTP_DECORATORS = ['Get', 'Post', 'Put', 'Patch', 'Delete', 'Options', 'Head', 'All'];

function decoratorName(expression) {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return expression.getText();
}

function decoratorCalls(node, names) {
  return (ts.getDecorators(node) ?? []).flatMap((decorator) => {
    const expression = decorator.expression;
    if (!ts.isCallExpression(expression) || !names.includes(decoratorName(expression.expression))) {
      return [];
    }
    return [expression];
  });
}

function staticString(call) {
  const argument = call.arguments[0];
  return argument && ts.isStringLiteralLike(argument) ? argument.text : '';
}

function guards(node) {
  return decoratorCalls(node, ['UseGuards'])
    .flatMap((call) => call.arguments.map((argument) => argument.getText()))
    .sort();
}

function joinRoute(basePath, methodPath) {
  return [basePath, methodPath]
    .filter(Boolean)
    .join('/')
    .replace(/^\/+|\/+$/g, '');
}

export async function extractRoutes(ctx) {
  const files = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] }))
    .filter((file) => file.endsWith('.controller.ts'))
    .sort();
  const routes = [];

  for (const file of files) {
    const text = await fs.readFile(file, 'utf8');
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    for (const declaration of source.statements) {
      if (!ts.isClassDeclaration(declaration)) continue;
      const controller = decoratorCalls(declaration, ['Controller'])[0];
      if (!controller || !declaration.name) continue;
      const classGuards = guards(declaration);
      const basePath = staticString(controller);
      for (const member of declaration.members) {
        if (!ts.isMethodDeclaration(member) || !member.name) continue;
        const methodName = member.name.getText(source);
        for (const http of decoratorCalls(member, HTTP_DECORATORS)) {
          const verb = decoratorName(http.expression).toUpperCase();
          const route = joinRoute(basePath, staticString(http));
          const sourceFile = rel(ctx.rootDir, file);
          routes.push({
            id: `${sourceFile}#${declaration.name.text}.${methodName}:${verb}`,
            file: sourceFile,
            controller: declaration.name.text,
            method: methodName,
            verb,
            path: `/${route}`,
            guards: [...new Set([...classGuards, ...guards(member)])].sort(),
          });
        }
      }
    }
  }
  return routes.sort((left, right) => left.id.localeCompare(right.id));
}

export function inferRouteGovernance(route) {
  const guards = new Set(route.guards);
  if (guards.has('PanelJwtAuthGuard')) {
    return { consumer: 'panel-tenant', policy: 'coordinated-rollout', owner: 'backend-panel' };
  }
  if (guards.has('MasterPanelJwtAuthGuard')) {
    return { consumer: 'panel-master', policy: 'coordinated-rollout', owner: 'backend-panel' };
  }
  if (guards.has('N8nAuthGuard')) {
    const isRag = route.path.includes('/meta-inbox/n8n/offer-events');
    return {
      consumer: isRag ? 'n8n-rag' : 'n8n',
      policy: 'frozen-coordinated',
      owner: 'backend-automation',
    };
  }
  if (guards.has('SimplificaAuthGuard')) {
    return {
      consumer: 'simplifica-service',
      policy: 'frozen-coordinated',
      owner: 'backend-simplifica',
    };
  }
  if (guards.has('MetaWebhookHmacGuard')) {
    return { consumer: 'meta', policy: 'frozen-coordinated', owner: 'backend-integrations' };
  }
  if (guards.has('BaileysInternalTokenGuard')) {
    return { consumer: 'internal-baileys', policy: 'coordinated-rollout', owner: 'backend-integrations' };
  }
  if (guards.has('FcaInternalTokenGuard')) {
    return { consumer: 'internal-fca', policy: 'coordinated-rollout', owner: 'backend-integrations' };
  }
  if (route.path === '/ping' || route.path === '/ping/db') {
    return { consumer: 'infra', policy: 'frozen-coordinated', owner: 'platform' };
  }
  if (route.file.endsWith('simplifica-panel.controller.ts')) {
    return { consumer: 'legacy', policy: 'coordinated-rollout', owner: 'backend-panel' };
  }
  if (route.file.endsWith('meta.controller.ts')) {
    return {
      consumer: 'meta',
      policy: 'public-exception',
      owner: 'backend-integrations',
      publicException: 'Meta webhook verification handshake.',
    };
  }
  if (route.file.endsWith('master-access-auth.controller.ts')) {
    return {
      consumer: 'panel-master',
      policy: 'public-exception',
      owner: 'backend-panel',
      publicException: 'Master authentication bootstrap endpoint.',
    };
  }
  if (route.file.endsWith('access-auth.controller.ts')) {
    return {
      consumer: 'panel-tenant',
      policy: 'public-exception',
      owner: 'backend-panel',
      publicException: 'Authentication bootstrap endpoint.',
    };
  }
  return { consumer: 'unclassified', policy: 'unclassified', owner: 'unassigned' };
}
