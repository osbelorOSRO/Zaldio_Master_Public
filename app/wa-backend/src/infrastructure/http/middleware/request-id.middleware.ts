import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { runWithRequestContext } from '../../../shared/request-context.js';

function normalizeRequestId(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const requestId = normalizeRequestId(req.header('x-request-id')) ?? randomUUID();
  res.setHeader('X-Request-Id', requestId);
  runWithRequestContext(requestId, next);
}
