import { logger } from '../shared/logger.js';

export function sanitizeSensitiveSignalLogs(): void {
  const globalPatchFlag = globalThis as { __waSignalLogPatched?: boolean };
  if (globalPatchFlag.__waSignalLogPatched) return;

  const globalConsole = globalThis.console;
  const originalInfo = globalConsole.info.bind(globalConsole);
  const originalWarn = globalConsole.warn.bind(globalConsole);

  globalConsole.info = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (
      first === 'Closing session:' ||
      first === 'Opening session:' ||
      first === 'Removing old closed session:'
    ) {
      const entry = args[1] as any;
      const baseKeyType = entry?.indexInfo?.baseKeyType ?? 'N/A';
      const isClosed = entry?.indexInfo?.closed !== -1;
      logger.info('[WA-SIGNAL] ' + first.replace(':', ''), { baseKeyType, closed: isClosed });
      return;
    }
    originalInfo(...(args as Parameters<typeof globalConsole.info>));
  };

  globalConsole.warn = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (
      (first === 'Session already closed' || first === 'Session already open') &&
      args.length > 1
    ) {
      originalWarn(`[WA-SIGNAL] ${first}`);
      return;
    }
    originalWarn(...(args as Parameters<typeof globalConsole.warn>));
  };

  globalPatchFlag.__waSignalLogPatched = true;
}
