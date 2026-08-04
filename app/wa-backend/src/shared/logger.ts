// src/shared/logger.ts
import { env } from '../config/env.js';
import { getRequestId } from './request-context.js';

type Level = 'debug' | 'info' | 'warn' | 'error';

const order: Record<Level, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function shouldLog(level: Level): boolean {
  const current = (env.logLevel as Level) || 'info';
  return order[level] >= order[current];
}

function safeJson(v: unknown): unknown {
  try {
    return JSON.parse(JSON.stringify(v));
  } catch {
    return '[unserializable]';
  }
}

function write(level: Level, msg: string, meta?: unknown): void {
  const requestId = getRequestId();
  process.stdout.write(
    JSON.stringify({
      level,
      time: new Date().toISOString(),
      msg,
      ...(requestId ? { requestId } : {}),
      ...(meta === undefined ? {} : { meta: safeJson(meta) }),
    }) + '\n',
  );
}

export const logger = {
  debug: (msg: string, meta?: unknown) => shouldLog('debug') && write('debug', msg, meta),
  info: (msg: string, meta?: unknown) => shouldLog('info') && write('info', msg, meta),
  warn: (msg: string, meta?: unknown) => shouldLog('warn') && write('warn', msg, meta),
  error: (msg: string, meta?: unknown) => shouldLog('error') && write('error', msg, meta),
};

export const log = logger;
