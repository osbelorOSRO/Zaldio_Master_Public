import { AREA_CODES } from '../shared/config.mjs';
import { finding } from '../shared/report.mjs';
import { lineNumberForIndex, readText } from '../shared/scan-files.mjs';

const AREA = AREA_CODES[13];

const CRITICAL_FILES = [
  'src/stage-control/stage-control.service.ts',
  'src/meta-inbox/services/message-send.service.ts',
  'src/meta-inbox/services/thread-assignment.service.ts',
  'src/meta-inbox/services/thread-control-usecase.service.ts',
  'src/meta-inbox/services/thread-assignment-usecase.service.ts',
  'src/meta-inbox/services/whatsapp-identity.service.ts',
];

const FORBIDDEN_TX_PATTERNS = [
  'invalidateThreadCache(',
  'notifyThreadUpsert(',
  'notifyThreadRowUpsert(',
  'notificarMetaInboxThreadUpsert(',
  'maybeAutoAssignThread(',
  '.add(',
  'httpService.',
  'fetch(',
];

export async function check(ctx) {
  const findings = [];

  for (const relativePath of CRITICAL_FILES) {
    const file = `${ctx.rootDir}/${relativePath}`;
    const text = await readText(file);

    if (
      (relativePath.includes('thread-control-usecase.service.ts') ||
        relativePath.includes('whatsapp-identity.service.ts')) &&
      !text.includes('runInTransaction(')
    ) {
      findings.push(
        finding({
          area: AREA,
          code: 'critical-flow-without-runintransaction',
          severity: 'fail',
          message:
            'Flujo critico de Area 13 sin runInTransaction explicito en archivo de escritura.',
          file: relativePath,
          fix: 'Encapsular escrituras de negocio y thread_events en una unica tx.',
        }),
      );
    }

    for (const token of ['Date.now(', 'Math.random(']) {
      for (const index of findAllIndexes(text, token)) {
        if (!isSuspiciousTimeOrRandomUsage(text, index)) continue;
        findings.push(
          finding({
            area: AREA,
            code: 'time-or-random-in-critical-consistency-flow',
            severity: 'fail',
            message:
              'Uso de tiempo/random en flujo critico de consistencia; no sirve como dedupe estable.',
            file: relativePath,
            line: lineNumberForIndex(text, index),
            fix: 'Reemplazar por clave natural o por estado durable comprometido en DB.',
          }),
        );
      }
    }

    for (const block of extractTransactionBlocks(text)) {
      for (const pattern of FORBIDDEN_TX_PATTERNS) {
        const index = block.content.indexOf(pattern);
        if (index === -1) continue;
        findings.push(
          finding({
            area: AREA,
            code: 'post-commit-effect-inside-transaction',
            severity: 'fail',
            message:
              'Efecto post-commit detectado dentro de una transaccion critica de Area 13.',
            file: relativePath,
            line: lineNumberForIndex(text, block.start + index),
            fix: 'Mover cache, websocket, queue o HTTP externo fuera de la tx DB.',
          }),
        );
      }
    }
  }

  return findings;
}

function findAllIndexes(text, token) {
  const indexes = [];
  let fromIndex = 0;
  while (true) {
    const index = text.indexOf(token, fromIndex);
    if (index === -1) break;
    indexes.push(index);
    fromIndex = index + token.length;
  }
  return indexes;
}

function isSuspiciousTimeOrRandomUsage(text, index) {
  const start = Math.max(0, index - 160);
  const end = Math.min(text.length, index + 160);
  const context = text.slice(start, end);

  if (
    /elapsed|window|timeout|ttl|occurredAt|getTime\(\)|lastIncoming/i.test(
      context,
    )
  ) {
    return false;
  }

  return /dedupe|idempot|externalEventId|sessionId|eventType|key/i.test(
    context,
  );
}

function extractTransactionBlocks(text) {
  const blocks = [];
  for (const token of ['runInTransaction(async', '$transaction(async']) {
    let fromIndex = 0;
    while (true) {
      const start = text.indexOf(token, fromIndex);
      if (start === -1) break;
      const bodyStart = text.indexOf('{', start);
      if (bodyStart === -1) break;
      const bodyEnd = findMatchingBrace(text, bodyStart);
      if (bodyEnd === -1) break;
      blocks.push({
        start: bodyStart,
        end: bodyEnd,
        content: text.slice(bodyStart, bodyEnd + 1),
      });
      fromIndex = bodyEnd + 1;
    }
  }
  return blocks;
}

function findMatchingBrace(text, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i += 1) {
    const char = text[i];
    if (char === '{') depth += 1;
    if (char === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}
