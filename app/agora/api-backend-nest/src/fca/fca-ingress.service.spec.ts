import { BadRequestException } from '@nestjs/common';
import { FcaIngressService } from './fca-ingress.service';
import { DEFAULT_FCA_SESSION_KEY } from '../fca-config/fca-config.service';

const makeQueue = () => ({ add: jest.fn().mockResolvedValue({ id: '1' }) });

const validEnvelope = () => ({
  externalEventId: 'fca:event:123',
  actorExternalId: 'fb-actor:456',
  eventType: 'message',
  occurredAt: '2026-05-01T10:00:00.000Z',
  payload: { text: 'Hola', platform: 'facebook_personal' },
});

const makeSvc = () => new FcaIngressService(makeQueue() as any);

describe('FcaIngressService', () => {
  describe('ingestEnvelope — happy path', () => {
    it('acepta un envelope válido y retorna accepted: true', async () => {
      const svc = makeSvc();
      const result = await svc.ingestEnvelope(validEnvelope());
      expect(result.accepted).toBe(true);
      expect(result.externalEventId).toBe('fca:event:123');
    });

    it('encola el mensaje con jobId basado en externalEventId', async () => {
      const queue = makeQueue();
      const svc = new FcaIngressService(queue as any);
      await svc.ingestEnvelope(validEnvelope());
      expect(queue.add).toHaveBeenCalledWith(
        'fca.message',
        expect.objectContaining({ externalEventId: 'fca:event:123' }),
        expect.objectContaining({ jobId: 'fca_event_123' }),
      );
    });

    it('normaliza el envelope con provider=FCA y objectType=FACEBOOK', async () => {
      const queue = makeQueue();
      const svc = new FcaIngressService(queue as any);
      await svc.ingestEnvelope(validEnvelope());
      const enqueued = (queue.add as jest.Mock).mock.calls[0][1];
      expect(enqueued.provider).toBe('FCA');
      expect(enqueued.objectType).toBe('FACEBOOK');
      expect(enqueued.pipeline).toBe('MESSAGES');
    });

    it('usa DEFAULT_FCA_SESSION_KEY cuando sessionKey no se provee', async () => {
      const queue = makeQueue();
      const svc = new FcaIngressService(queue as any);
      await svc.ingestEnvelope(validEnvelope());
      const enqueued = (queue.add as jest.Mock).mock.calls[0][1];
      expect(enqueued.sessionKey).toBe(DEFAULT_FCA_SESSION_KEY);
    });

    it('agrega platform=facebook_personal si payload no lo tiene', async () => {
      const queue = makeQueue();
      const svc = new FcaIngressService(queue as any);
      const env = { ...validEnvelope(), payload: { text: 'Hola' } };
      await svc.ingestEnvelope(env);
      const enqueued = (queue.add as jest.Mock).mock.calls[0][1];
      expect(enqueued.payload.platform).toBe('facebook_personal');
    });
  });

  describe('ingestEnvelope — validaciones', () => {
    it('lanza BadRequestException si falta externalEventId', async () => {
      const svc = makeSvc();
      const env = { ...validEnvelope(), externalEventId: undefined };
      await expect(svc.ingestEnvelope(env)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('lanza BadRequestException si falta actorExternalId', async () => {
      const svc = makeSvc();
      const env = { ...validEnvelope(), actorExternalId: '' };
      await expect(svc.ingestEnvelope(env)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('lanza BadRequestException si occurredAt no es fecha válida', async () => {
      const svc = makeSvc();
      const env = { ...validEnvelope(), occurredAt: 'no-es-fecha' };
      await expect(svc.ingestEnvelope(env)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('lanza BadRequestException si payload es un array', async () => {
      const svc = makeSvc();
      const env = { ...validEnvelope(), payload: [1, 2, 3] };
      await expect(svc.ingestEnvelope(env)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('lanza BadRequestException si payload es null', async () => {
      const svc = makeSvc();
      const env = { ...validEnvelope(), payload: null };
      await expect(svc.ingestEnvelope(env)).rejects.toThrow(
        BadRequestException,
      );
    });
  });
});
