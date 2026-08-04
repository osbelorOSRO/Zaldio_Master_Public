import { registerRateLimits } from './register-rate-limits';
import { crearLimitadores } from '../shared/rate-limiter';

jest.mock('../shared/rate-limiter', () => ({
  crearLimitadores: jest.fn(),
}));

function makeLimiter(name: string) {
  return jest.fn((_req, _res, next?: () => void) => next?.()).mockName(name);
}

function makeLimiters() {
  return {
    limitadorMediaGuardar: makeLimiter('limitadorMediaGuardar'),
    limitadorMediaUploadTts: makeLimiter('limitadorMediaUploadTts'),
    limitadorMediaSend: makeLimiter('limitadorMediaSend'),
    limitadorBaileysEvents: makeLimiter('limitadorBaileysEvents'),
    limitadorN8n: makeLimiter('limitadorN8n'),
    limitadorPanelEnvio: makeLimiter('limitadorPanelEnvio'),
    limitadorPanelGeneral: makeLimiter('limitadorPanelGeneral'),
    limitadorRespuestasRapidas: makeLimiter('limitadorRespuestasRapidas'),
    limitadorPing: makeLimiter('limitadorPing'),
    limitadorWebhookMetaPost: makeLimiter('limitadorWebhookMetaPost'),
    limitadorWebhookMetaGet: makeLimiter('limitadorWebhookMetaGet'),
    limitadorLegal: makeLimiter('limitadorLegal'),
    limitadorLogin: makeLimiter('limitadorLogin'),
    limitadorRecuperacion: makeLimiter('limitadorRecuperacion'),
    limitadorRegistro: makeLimiter('limitadorRegistro'),
    limitadorSesionesAdmin: makeLimiter('limitadorSesionesAdmin'),
    limitadorSettings: makeLimiter('limitadorSettings'),
    limitadorSalesRecord: makeLimiter('limitadorSalesRecord'),
    limitadorRaiz: makeLimiter('limitadorRaiz'),
    limitadorSimplifica: makeLimiter('limitadorSimplifica'),
  };
}

describe('registerRateLimits', () => {
  it('registra el limitador raiz solo para / y no como catch-all', () => {
    const limiters = makeLimiters();
    (crearLimitadores as jest.Mock).mockReturnValue(limiters);
    const app = { use: jest.fn() };
    const config = {
      get: jest.fn((key: string) => {
        if (key === 'REDIS_HOST') return 'redis';
        if (key === 'REDIS_PORT') return 6379;
        if (key === 'REDIS_PASSWORD') return 'secret';
        return undefined;
      }),
    };

    registerRateLimits(app as any, config as any, 'tenant');

    expect(app.use).toHaveBeenCalledWith(/^\/$/, limiters.limitadorRaiz);
    expect(app.use).not.toHaveBeenCalledWith('/', limiters.limitadorRaiz);
  });
});
