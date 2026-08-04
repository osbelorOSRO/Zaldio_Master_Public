import { FcaConfigService } from './fca-config.service';
import { FcaConfigRepository } from './repositories/fca-config.repository';

const TEST_KEY = 'abcdef0123456789abcdef0123456789';

const makeCache = () => ({
  get: jest.fn().mockResolvedValue(undefined),
  set: jest.fn().mockResolvedValue(undefined),
  del: jest.fn().mockResolvedValue(undefined),
});

const makePrisma = () => ({
  fca_session: {
    findUnique: jest.fn().mockResolvedValue(null),
    findMany: jest.fn().mockResolvedValue([]),
    upsert: jest.fn().mockResolvedValue({}),
    delete: jest.fn().mockResolvedValue({}),
  },
});

const makeConfig = () => ({
  get: jest.fn().mockReturnValue(TEST_KEY),
});

const makeSvc = (prisma = makePrisma(), cache = makeCache()) => {
  return new FcaConfigService(
    new FcaConfigRepository(prisma as any),
    cache as any,
    makeConfig() as any,
  );
};

describe('FcaConfigService — cifrado', () => {
  it('encrypt y decrypt son inversos', () => {
    const svc = makeSvc();
    const encrypted = (svc as any).encrypt('app-state-data');
    expect((svc as any).decrypt(encrypted)).toBe('app-state-data');
  });

  it('cada encrypt produce ciphertext único', () => {
    const svc = makeSvc();
    expect((svc as any).encrypt('x')).not.toBe((svc as any).encrypt('x'));
  });

  it('decryptRow descifra app_state y pasa el resto', () => {
    const svc = makeSvc();
    const encrypted = (svc as any).encrypt('state-data');
    const result = (svc as any).decryptRow({
      session_key: 'default',
      app_state: encrypted,
      fb_user_id: 'user123',
      display_name: null,
      enabled: true,
      fb_user_name: null,
      updated_at: new Date(),
    });
    expect(result.app_state).toBe('state-data');
    expect(result.fb_user_id).toBe('user123');
  });

  it('maskRow enmascara app_state', () => {
    const svc = makeSvc();
    const result = (svc as any).maskRow({
      app_state: 'secreto',
      fb_user_id: 'user',
    });
    expect(result.app_state).toBe('••••••••');
    expect(result.fb_user_id).toBe('user');
  });
});

describe('FcaConfigService — get / getSecret', () => {
  it('get devuelve {} si no hay fila para esa sesión', async () => {
    const svc = makeSvc(makePrisma(), makeCache());
    expect(await svc.get('inexistente')).toEqual({});
  });

  it('get usa cache si disponible y no llama a prisma', async () => {
    const cache = makeCache();
    cache.get.mockResolvedValue({ fb_user_id: 'user' });
    const prisma = makePrisma();
    const svc = makeSvc(prisma, cache);
    await svc.get('default');
    expect(prisma.fca_session.findUnique).not.toHaveBeenCalled();
  });

  it('getSecret devuelve null si no hay fila', async () => {
    const svc = makeSvc(makePrisma(), makeCache());
    expect(await svc.getSecret('default', 'app_state')).toBeNull();
  });

  it('reveal devuelve null para campo no encriptado', async () => {
    const svc = makeSvc();
    expect(await svc.reveal('default', 'fb_user_id')).toBeNull();
  });
});

describe('FcaConfigService — upsert', () => {
  it('cifra app_state antes de guardar y no filtra session_key en los datos', async () => {
    const prisma = makePrisma();
    const cache = makeCache();
    const svc = makeSvc(prisma, cache);
    await svc.upsert('perfil-2', {
      session_key: 'perfil-2',
      app_state: 'raw-state',
      display_name: 'Perfil 2',
    });

    expect(prisma.fca_session.upsert).toHaveBeenCalledTimes(1);
    const call = prisma.fca_session.upsert.mock.calls[0][0];
    expect(call.where).toEqual({ session_key: 'perfil-2' });
    expect(call.update.app_state).not.toBe('raw-state');
    expect(call.update.display_name).toBe('Perfil 2');
    expect(call.update.session_key).toBeUndefined();
    expect(cache.del).toHaveBeenCalledWith('fca_session:perfil-2');
  });
});

describe('FcaConfigService — MQTT status', () => {
  it('getMqttStatus devuelve null antes de setMqttStatus', () => {
    const svc = makeSvc();
    expect(svc.getMqttStatus('default')).toBeNull();
  });

  it('setMqttStatus y getMqttStatus trabajan juntos por sesión', () => {
    const svc = makeSvc();
    svc.setMqttStatus('default', {
      mqtt_connected: true,
      event: 'connected',
      fb_user_id: 'user123',
      fb_user_name: 'Test User',
    });
    const status = svc.getMqttStatus('default');
    expect(status?.mqtt_connected).toBe(true);
    expect(status?.event).toBe('connected');
    expect(status?.fb_user_id).toBe('user123');
    expect(status?.updated_at).toBeDefined();
    expect(svc.getMqttStatus('perfil-2')).toBeNull();
  });

  it('setMqttStatus acepta fb_user_id null', () => {
    const svc = makeSvc();
    svc.setMqttStatus('default', {
      mqtt_connected: false,
      event: 'disconnected',
    });
    expect(svc.getMqttStatus('default')?.fb_user_id).toBeNull();
  });

  it('listAllMqttStatuses devuelve un snapshot de todas las sesiones conocidas', () => {
    const svc = makeSvc();
    svc.setMqttStatus('perfil-2', { mqtt_connected: true, event: 'connected' });
    svc.setMqttStatus('perfil-3', {
      mqtt_connected: false,
      event: 'disconnected',
    });
    const snapshot = svc.listAllMqttStatuses();
    expect(snapshot).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sessionKey: 'perfil-2',
          mqtt_connected: true,
        }),
        expect.objectContaining({
          sessionKey: 'perfil-3',
          mqtt_connected: false,
        }),
      ]),
    );
    expect(snapshot).toHaveLength(2);
  });
});
