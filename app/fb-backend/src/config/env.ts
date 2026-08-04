import { logger } from '../logger';

export const env = {
  port: parseInt(process.env.PORT || '3001', 10),
  nestjsInternalUrl: process.env.NESTJS_INTERNAL_URL || 'http://backend:4001',
  fcaInternalToken: process.env.FCA_INTERNAL_TOKEN || '',
  // URL base HTTP del microservicio Go (sin trailing slash)
  goTransportHttpUrl: (process.env.GO_TRANSPORT_URL || 'http://fb-go:3100').replace(/\/+$/, ''),
  // URL WebSocket del microservicio Go
  get goTransportWsUrl(): string {
    return this.goTransportHttpUrl.replace(/^http/, 'ws') + '/listen';
  },
};

if (!env.fcaInternalToken) {
  logger.error('FCA_INTERNAL_TOKEN no está definido');
  process.exit(1);
}

if (!process.env.GO_TRANSPORT_URL) {
  logger.warn('GO_TRANSPORT_URL no está definido, usando valor por defecto', {
    defaultUrl: 'http://fb-go:3100',
  });
}
