import { getRequestId } from './requestContext.js';

type Level = 'info' | 'warn' | 'error' | 'debug';

function log(level: Level, msg: string, ctx?: Record<string, unknown>): void {
  const requestId = getRequestId();
  process.stdout.write(
    JSON.stringify({
      level,
      time: new Date().toISOString(),
      msg,
      ...(requestId ? { requestId } : {}),
      ...ctx,
    }) + '\n',
  );
}

export const logger = {
  info:  (msg: string, ctx?: Record<string, unknown>) => log('info',  msg, ctx),
  warn:  (msg: string, ctx?: Record<string, unknown>) => log('warn',  msg, ctx),
  error: (msg: string, ctx?: Record<string, unknown>) => log('error', msg, ctx),
  debug: (msg: string, ctx?: Record<string, unknown>) => log('debug', msg, ctx),
};
