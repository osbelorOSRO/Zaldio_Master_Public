import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app';

describe('createApp()', () => {
  const makeGateway = () => ({
    isConnected: vi.fn(() => true),
    sendMessage: vi.fn(),
  });

  it('expone health con estado del gateway', async () => {
    const gateway = makeGateway();
    const app = createApp(gateway, 'secret');

    const res = await request(app).get('/health').expect(200);

    expect(res.body).toEqual({ ok: true, service: 'fb-backend', wsConnected: true });
    expect(gateway.isConnected).toHaveBeenCalledOnce();
  });

  it('rechaza /enviar-mensaje sin token interno valido', async () => {
    const gateway = makeGateway();
    const app = createApp(gateway, 'secret');

    await request(app)
      .post('/enviar-mensaje')
      .send({ threadID: 't-1', text: 'hola' })
      .expect(403);

    await request(app)
      .post('/enviar-mensaje')
      .set('x-internal-token', 'otro')
      .send({ threadID: 't-1', text: 'hola' })
      .expect(403);
  });

  it('valida body de /enviar-mensaje', async () => {
    const gateway = makeGateway();
    const app = createApp(gateway, 'secret');

    await request(app)
      .post('/enviar-mensaje')
      .set('x-internal-token', 'secret')
      .send({ threadID: 't-1' })
      .expect(400);
  });

  it('valida que sessionKey sea requerido en /enviar-mensaje', async () => {
    const gateway = makeGateway();
    const app = createApp(gateway, 'secret');

    await request(app)
      .post('/enviar-mensaje')
      .set('x-internal-token', 'secret')
      .send({ threadID: 't-1', text: 'hola' })
      .expect(400);
  });

  it('envia mensaje al gateway cuando auth y body son validos', async () => {
    const gateway = makeGateway();
    gateway.sendMessage.mockResolvedValue({ delivered: true });
    const app = createApp(gateway, 'secret');

    const res = await request(app)
      .post('/enviar-mensaje')
      .set('x-internal-token', 'secret')
      .send({ sessionKey: 'default', threadID: 't-1', text: 'hola' })
      .expect(200);

    expect(gateway.sendMessage).toHaveBeenCalledWith('default', 't-1', 'hola');
    expect(res.body).toEqual({ ok: true, result: { delivered: true } });
  });

  it('rechaza /enviar-adjunto sin token interno valido', async () => {
    const gateway = makeGateway();
    const app = createApp(gateway, 'secret');

    await request(app).post('/enviar-adjunto').send({}).expect(403);
    await request(app)
      .post('/enviar-adjunto')
      .set('x-internal-token', 'secret')
      .send({})
      .expect(501);
  });
});
