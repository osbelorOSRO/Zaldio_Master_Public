import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { DelegationGateService } from './delegation-gate.service';
import { MessageNormalizerService } from './message-normalizer.service';
import { DelegationGateRepository } from '../repositories/delegation-gate.repository';

describe('DelegationGateService', () => {
  let service: DelegationGateService;
  let repo: {
    findLatestLifecycleState: jest.Mock;
    findThreadForControl: jest.Mock;
    clearAwaitingFirstIncomingDelegate: jest.Mock;
    findThreadDelegationRow: jest.Mock;
  };
  const TX = {} as unknown as Prisma.TransactionClient;

  beforeEach(async () => {
    repo = {
      findLatestLifecycleState: jest.fn(),
      findThreadForControl: jest.fn(),
      clearAwaitingFirstIncomingDelegate: jest.fn(),
      findThreadDelegationRow: jest.fn(),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DelegationGateService,
        MessageNormalizerService,
        { provide: DelegationGateRepository, useValue: repo },
      ],
    }).compile();
    service = module.get<DelegationGateService>(DelegationGateService);
  });

  // --- isInboxMessageEvent ---

  describe('isInboxMessageEvent', () => {
    it.each(['message', 'postback', 'reaction', 'unsupported', 'message_echo'])(
      'returns true for "%s"',
      (eventType) => {
        expect(service.isInboxMessageEvent(eventType)).toBe(true);
      },
    );

    it('returns true when event has messaging. prefix', () => {
      expect(service.isInboxMessageEvent('messaging.message')).toBe(true);
    });

    it('returns false for message_reads', () => {
      expect(service.isInboxMessageEvent('message_reads')).toBe(false);
    });

    it('returns false for delivery event', () => {
      expect(service.isInboxMessageEvent('message_deliveries')).toBe(false);
    });

    it('returns false for undefined', () => {
      expect(service.isInboxMessageEvent(undefined)).toBe(false);
    });
  });

  // --- isDelegableIncomingEvent ---

  describe('isDelegableIncomingEvent', () => {
    it('returns true for META incoming message', () => {
      expect(
        service.isDelegableIncomingEvent('META', 'message', 'INCOMING'),
      ).toBe(true);
    });

    it('returns true for BAILEYS incoming message', () => {
      expect(
        service.isDelegableIncomingEvent('BAILEYS', 'message', 'INCOMING'),
      ).toBe(true);
    });

    it('returns true for FCA incoming message', () => {
      expect(
        service.isDelegableIncomingEvent('FCA', 'message', 'INCOMING'),
      ).toBe(true);
    });

    it('returns true regardless of provider casing', () => {
      expect(
        service.isDelegableIncomingEvent('meta', 'message', 'INCOMING'),
      ).toBe(true);
      expect(
        service.isDelegableIncomingEvent('baileys', 'message', 'INCOMING'),
      ).toBe(true);
    });

    it('returns false for OUTGOING direction', () => {
      expect(
        service.isDelegableIncomingEvent('META', 'message', 'OUTGOING'),
      ).toBe(false);
    });

    it('returns false for SYSTEM direction', () => {
      expect(
        service.isDelegableIncomingEvent('META', 'message', 'SYSTEM'),
      ).toBe(false);
    });

    it('returns false for postback (non-message event)', () => {
      expect(
        service.isDelegableIncomingEvent('META', 'postback', 'INCOMING'),
      ).toBe(false);
    });

    it('returns false for unknown provider', () => {
      expect(
        service.isDelegableIncomingEvent('UNKNOWN', 'message', 'INCOMING'),
      ).toBe(false);
    });

    it('defaults to META when provider is undefined (returns true for incoming message)', () => {
      expect(
        service.isDelegableIncomingEvent(undefined, 'message', 'INCOMING'),
      ).toBe(true);
    });
  });

  // --- getLatestLifecycleState ---

  describe('getLatestLifecycleState', () => {
    it('returns state from query result', async () => {
      repo.findLatestLifecycleState.mockResolvedValue({ state: 'QUALIFIED' });
      const result = await service.getLatestLifecycleState(TX, 'actor1');
      expect(result).toBe('QUALIFIED');
    });

    it('returns BLOCKED state correctly', async () => {
      repo.findLatestLifecycleState.mockResolvedValue({ state: 'BLOCKED' });
      const result = await service.getLatestLifecycleState(TX, 'actor1');
      expect(result).toBe('BLOCKED');
    });

    it('returns null when actor has no lifecycle rows', async () => {
      repo.findLatestLifecycleState.mockResolvedValue(null);
      const result = await service.getLatestLifecycleState(TX, 'actor1');
      expect(result).toBeNull();
    });
  });

  // --- getDelegationControlState ---

  describe('getDelegationControlState', () => {
    it('returns blocked=false when thread is OPEN with N8N attention mode', async () => {
      repo.findThreadForControl.mockResolvedValue({
        session_id: 'sess1',
        thread_status: 'OPEN',
        attention_mode: 'N8N',
        thread_stage: 'inicio',
        awaiting_first_incoming_delegate: false,
      });
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'PAGE',
      );
      expect(result.blocked).toBe(false);
      expect(result.sessionId).toBe('sess1');
    });

    it('blocks when threadStatus is CLOSED', async () => {
      repo.findThreadForControl.mockResolvedValue({
        session_id: 'sess1',
        thread_status: 'CLOSED',
        attention_mode: 'N8N',
        thread_stage: 'fin',
        awaiting_first_incoming_delegate: false,
      });
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'PAGE',
      );
      expect(result.blocked).toBe(true);
      expect(result.reason).toBe('thread_status_closed');
    });

    it('blocks when attentionMode is HUMAN', async () => {
      repo.findThreadForControl.mockResolvedValue({
        session_id: 'sess1',
        thread_status: 'OPEN',
        attention_mode: 'HUMAN',
        thread_stage: 'delegado_humano',
        awaiting_first_incoming_delegate: false,
      });
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'PAGE',
      );
      expect(result.blocked).toBe(true);
      expect(result.reason).toBe('attention_mode_human');
    });

    it('blocks when attentionMode is SYSTEM', async () => {
      repo.findThreadForControl.mockResolvedValue({
        session_id: 'sess1',
        thread_status: 'OPEN',
        attention_mode: 'SYSTEM',
        thread_stage: 'inicio',
        awaiting_first_incoming_delegate: false,
      });
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'PAGE',
      );
      expect(result.blocked).toBe(true);
      expect(result.reason).toBe('attention_mode_system');
    });

    it('blocks when awaitingFirstIncomingDelegate is true (takes priority)', async () => {
      repo.findThreadForControl.mockResolvedValue({
        session_id: 'sess1',
        thread_status: 'OPEN',
        attention_mode: 'N8N',
        thread_stage: 'inicio',
        awaiting_first_incoming_delegate: true,
      });
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'PAGE',
      );
      expect(result.blocked).toBe(true);
      expect(result.reason).toBe('awaiting_first_incoming_delegate');
    });

    it('returns blocked=false and null sessionId when no thread exists', async () => {
      repo.findThreadForControl.mockResolvedValue(null);
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'PAGE',
      );
      expect(result.blocked).toBe(false);
      expect(result.sessionId).toBeNull();
      expect(result.threadStatus).toBeNull();
    });

    it('corrección 2026-08-01: bloquea cuando SIMPLIFICA tiene una evaluación en curso (simplifica_input_gated)', async () => {
      repo.findThreadForControl.mockResolvedValue({
        session_id: 'sess1',
        thread_status: 'OPEN',
        attention_mode: 'SIMPLIFICA',
        thread_stage: 'salto_wait_check1',
        awaiting_first_incoming_delegate: false,
        simplifica_input_gated: true,
      });
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'PAGE',
      );
      expect(result.blocked).toBe(true);
      expect(result.reason).toBe('simplifica_input_gated');
      expect(result.simplificaInputGated).toBe(true);
    });

    it('corrección 2026-08-01: NO bloquea por el gate si attentionMode no es SIMPLIFICA, aunque la bandera esté en true', async () => {
      repo.findThreadForControl.mockResolvedValue({
        session_id: 'sess1',
        thread_status: 'OPEN',
        attention_mode: 'N8N',
        thread_stage: 'inicio',
        awaiting_first_incoming_delegate: false,
        simplifica_input_gated: true,
      });
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'PAGE',
      );
      expect(result.blocked).toBe(false);
    });

    it('corrección 2026-08-01: no bloquea cuando attentionMode es SIMPLIFICA pero el gate está apagado', async () => {
      repo.findThreadForControl.mockResolvedValue({
        session_id: 'sess1',
        thread_status: 'OPEN',
        attention_mode: 'SIMPLIFICA',
        thread_stage: 'clasificacion',
        awaiting_first_incoming_delegate: false,
        simplifica_input_gated: false,
      });
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'PAGE',
      );
      expect(result.blocked).toBe(false);
      expect(result.simplificaInputGated).toBe(false);
    });

    it('preserves threadStage in the result', async () => {
      repo.findThreadForControl.mockResolvedValue({
        session_id: 'sess1',
        thread_status: 'OPEN',
        attention_mode: 'N8N',
        thread_stage: 'oferta_alta',
        awaiting_first_incoming_delegate: false,
      });
      const result = await service.getDelegationControlState(
        TX,
        'actor1',
        'WHATSAPP',
      );
      expect(result.threadStage).toBe('oferta_alta');
    });
  });

  // --- clearAwaitingFirstIncomingDelegate ---

  describe('clearAwaitingFirstIncomingDelegate', () => {
    it('delega en el repository con el sessionId correcto', async () => {
      repo.clearAwaitingFirstIncomingDelegate.mockResolvedValue(undefined);
      await service.clearAwaitingFirstIncomingDelegate(TX, 'sess-abc');
      expect(repo.clearAwaitingFirstIncomingDelegate).toHaveBeenCalledTimes(1);
      expect(repo.clearAwaitingFirstIncomingDelegate).toHaveBeenCalledWith(
        TX,
        'sess-abc',
      );
    });
  });

  // --- buildThreadDelegationPayload ---

  describe('buildThreadDelegationPayload', () => {
    it('builds payload with thread data when thread exists', async () => {
      const threadRow = {
        threadId: 'tid1',
        sessionId: 'sess1',
        actorExternalId: 'actor1',
        objectType: 'PAGE',
        sourceChannel: null,
        threadStatus: 'OPEN',
        attentionMode: 'N8N',
        threadStage: 'inicio',
        displayName: 'Test',
        phone: null,
        email: null,
        notes: null,
        city: null,
        actorScore: null,
        actorLifecycleState: null,
        actorLifecycleUpdatedAt: null,
      };
      repo.findThreadDelegationRow.mockResolvedValue([threadRow]);
      const env = {
        externalEventId: 'evt1',
        actorExternalId: 'actor1',
        occurredAt: new Date().toISOString(),
        provider: 'META',
        objectType: 'PAGE',
        eventType: 'message',
        payload: { message: { text: 'Hola', mid: 'mid1' } },
      };
      const delegationControl = {
        sessionId: 'sess1',
        threadStatus: 'OPEN',
        attentionMode: 'N8N',
        threadStage: 'inicio',
      };

      const result = await service.buildThreadDelegationPayload(
        TX,
        env,
        delegationControl,
      );

      expect(result.sessionId).toBe('sess1');
      expect(result.externalEventId).toBe('evt1');
      expect(result.thread).toMatchObject({
        sessionId: 'sess1',
        actorExternalId: 'actor1',
      });
      const msg = result.message as Record<string, unknown>;
      expect(msg).toMatchObject({ eventKind: 'message' });
      expect(['INCOMING', 'OUTGOING', 'SYSTEM']).toContain(msg['direction']);
    });

    it('returns null thread when no thread row found', async () => {
      repo.findThreadDelegationRow.mockResolvedValue([]);
      const env = {
        externalEventId: 'evt2',
        actorExternalId: 'actor2',
        occurredAt: new Date().toISOString(),
        provider: 'META',
        objectType: 'PAGE',
        eventType: 'message',
        payload: {},
      };
      const delegationControl = {
        sessionId: 'sess2',
        threadStatus: null,
        attentionMode: null,
        threadStage: null,
      };

      const result = await service.buildThreadDelegationPayload(
        TX,
        env,
        delegationControl,
      );

      expect(result.thread).toBeNull();
      expect(result.contact).toBeNull();
    });

    it('normaliza FCA Marketplace sin sourceChannel para que Simplifica no rechace el webhook', async () => {
      repo.findThreadDelegationRow.mockResolvedValue([]);
      const result = await service.buildThreadDelegationPayload(
        TX,
        {
          externalEventId: 'evt-fca',
          actorExternalId: 'actor-fca',
          occurredAt: '2026-08-02T08:34:11.251Z',
          provider: 'FCA',
          objectType: 'FACEBOOK',
          eventType: 'message',
          payload: {
            message: { text: 'Buenos dias', mid: 'mid-fca' },
            marketplace: { title: 'Todos los planes Movistar' },
          },
        },
        {
          sessionId: 'FCA:FACEBOOK:actor-fca:thread-1',
          threadStatus: 'OPEN',
          attentionMode: 'SIMPLIFICA',
          threadStage: 'inicio',
        },
      );

      expect(result.message).toMatchObject({
        sourceChannel: 'fca_marketplace',
      });
    });

    it.each([
      {
        name: 'WhatsApp',
        provider: 'BAILEYS',
        objectType: 'WHATSAPP',
        payload: { message: { text: 'Hola', mid: 'mid-wa' } },
        expectedSourceChannel: 'baileys_whatsapp',
      },
      {
        name: 'FCA Facebook',
        provider: 'FCA',
        objectType: 'FACEBOOK',
        payload: { message: { text: 'Hola', mid: 'mid-fca-fb' } },
        expectedSourceChannel: 'fca_facebook',
      },
      {
        name: 'Fanpage',
        provider: 'META',
        objectType: 'PAGE',
        payload: {
          message: {
            text: 'Hola',
            mid: 'mid-page',
            messageSource: 'inbox_dm',
          },
        },
        expectedSourceChannel: 'meta_page',
      },
      {
        name: 'Instagram',
        provider: 'META',
        objectType: 'INSTAGRAM',
        payload: {
          message: {
            text: 'Hola',
            mid: 'mid-ig',
            messageSource: 'inbox_dm',
          },
        },
        expectedSourceChannel: 'instagram_dm',
      },
    ])(
      'normaliza $name a sourceChannel canonico para Simplifica',
      async ({ provider, objectType, payload, expectedSourceChannel }) => {
        repo.findThreadDelegationRow.mockResolvedValue([]);
        const result = await service.buildThreadDelegationPayload(
          TX,
          {
            externalEventId: `evt-${expectedSourceChannel}`,
            actorExternalId: 'actor-1',
            occurredAt: '2026-08-02T12:00:00.000Z',
            provider,
            objectType,
            eventType: 'message',
            payload,
          },
          {
            sessionId: `${provider}:${objectType}:actor-1:thread-1`,
            threadStatus: 'OPEN',
            attentionMode: 'SIMPLIFICA',
            threadStage: 'inicio',
          },
        );

        expect(result.message).toMatchObject({
          sourceChannel: expectedSourceChannel,
        });
      },
    );
  });

  // --- static constants ---

  describe('static constants', () => {
    it('DELEGATION_BLOCKING_ATTENTION_MODES includes HUMAN, SYSTEM', () => {
      expect(
        DelegationGateService.DELEGATION_BLOCKING_ATTENTION_MODES.has('HUMAN'),
      ).toBe(true);
      expect(
        DelegationGateService.DELEGATION_BLOCKING_ATTENTION_MODES.has('SYSTEM'),
      ).toBe(true);
      expect(
        DelegationGateService.DELEGATION_BLOCKING_ATTENTION_MODES.has('PAUSED'),
      ).toBe(false);
      expect(
        DelegationGateService.DELEGATION_BLOCKING_ATTENTION_MODES.has('N8N'),
      ).toBe(false);
    });

    it('DELEGATION_BLOCKING_THREAD_STATUSES includes solo CLOSED', () => {
      expect(
        DelegationGateService.DELEGATION_BLOCKING_THREAD_STATUSES.has('PAUSED'),
      ).toBe(false);
      expect(
        DelegationGateService.DELEGATION_BLOCKING_THREAD_STATUSES.has('CLOSED'),
      ).toBe(true);
      expect(
        DelegationGateService.DELEGATION_BLOCKING_THREAD_STATUSES.has('OPEN'),
      ).toBe(false);
    });
  });
});
