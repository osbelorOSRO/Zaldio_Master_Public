import { Test } from '@nestjs/testing';
import { IncomingMessagePersistenceService } from './incoming-message-persistence.service';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { WEBSOCKET_NOTIFIER_GATEWAY } from '../../../websocket-notifier/interfaces/websocket-notifier-gateway.interface';
import { META_INBOX_GATEWAY } from '../../../meta-inbox/interfaces/meta-inbox-gateway.interface';
import { ConversationBootstrapService } from '../../bootstrap/conversation-bootstrap.service';
import { MessageNormalizerService } from './message-normalizer.service';
import { IncomingLeadRepository } from '../repositories/incoming-lead.repository';
import { IncomingMessagePersistenceRepository } from '../repositories/incoming-message-persistence.repository';
import { IntegrationConfigService } from '../../../integration-config/integration-config.service';
import { IncomingMessageEnvelope } from '../incoming-message-envelope';
import { FCA_MARKETPLACE_IMAGE_SYNC_GATEWAY } from '../interfaces/fca-marketplace-image-sync-gateway.interface';
import { WHATSAPP_AD_IMAGE_SYNC_GATEWAY } from '../interfaces/whatsapp-ad-image-sync-gateway.interface';

// ─── Fixtures ──────────────────────────────────────────────────────────────────

const BASE_ENV: IncomingMessageEnvelope = {
  externalEventId: 'evt-abc-001',
  actorExternalId: '56912345678',
  provider: 'META',
  objectType: 'PAGE',
  pipeline: 'MESSAGES',
  eventType: 'messaging.message',
  occurredAt: '2024-01-15T10:00:00.000Z',
  payload: { message: { mid: 'mid-001', text: 'Hola' } },
};

const OPEN_THREAD = {
  session_id: 'META:PAGE:56912345678',
  thread_status: 'OPEN',
};
const ARCHIVED_THREAD = {
  session_id: 'META:PAGE:56912345678',
  thread_status: 'ARCHIVED',
};
const CLOSED_THREAD = {
  session_id: 'META:PAGE:56912345678',
  thread_status: 'CLOSED',
};

// ─── Mock builders ─────────────────────────────────────────────────────────────

type PrismaMock = ReturnType<typeof buildPrisma>;

function buildPrisma(): {
  threads: { findFirst: jest.Mock; update: jest.Mock };
  thread_messages: { findFirst: jest.Mock };
  $transaction: jest.Mock;
  $queryRawUnsafe: jest.Mock;
  $executeRawUnsafe: jest.Mock;
} {
  const prisma = {
    threads: {
      findFirst: jest.fn().mockResolvedValue(OPEN_THREAD),
      update: jest.fn().mockResolvedValue({}),
    },
    thread_messages: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
    $queryRawUnsafe: jest
      .fn()
      .mockResolvedValue([{ externalEventId: BASE_ENV.externalEventId }]),
    $executeRawUnsafe: jest.fn().mockResolvedValue(undefined),
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((cb: (tx: typeof prisma) => unknown) =>
    cb(prisma),
  );
  return prisma;
}

function buildNormalizer(overrides?: Partial<Record<string, jest.Mock>>) {
  return {
    resolveDirection: jest.fn().mockReturnValue('INCOMING'),
    extractIncomingMedia: jest.fn().mockReturnValue(null),
    resolveVisibleContentText: jest.fn().mockReturnValue('Hola'),
    resolveIncomingMediaCaption: jest.fn().mockReturnValue(null),
    resolveSourceChannel: jest.fn().mockReturnValue(null),
    resolveMessageType: jest.fn().mockReturnValue('text'),
    resolveSenderType: jest.fn().mockReturnValue('USER'),
    resolveStructuredPayload: jest.fn().mockReturnValue({}),
    normalizeWhatsappIdentity: jest.fn().mockReturnValue(null),
    normalizeExternalAdContext: jest.fn().mockReturnValue(null),
    extractWhatsappPhone: jest.fn().mockReturnValue(null),
    cleanContactDisplayName: jest.fn((value) => value ?? null),
    ...(overrides ?? {}),
  };
}

function buildIntegrationConfig(simplificaEnabled = false) {
  return {
    getConfig: jest.fn().mockResolvedValue({
      id: 1,
      integration_type: 'META_PAGE',
      welcome_enabled: true,
      welcome_text: null,
      simplifica_enabled: simplificaEnabled,
      updated_at: new Date(),
    }),
  };
}

async function buildService(
  prisma: PrismaMock,
  opts: {
    normalizerOverrides?: Partial<Record<string, jest.Mock>>;
    simplificaEnabled?: boolean;
    shouldWelcome?: boolean;
  } = {},
) {
  const {
    normalizerOverrides,
    simplificaEnabled = false,
    shouldWelcome = false,
  } = opts;

  const websocketNotifier = {
    notificarMetaInboxMessageNew: jest.fn().mockResolvedValue(undefined),
    notificarMetaInboxThreadUpsert: jest.fn().mockResolvedValue(undefined),
    notificarGlobito: jest.fn().mockResolvedValue(undefined),
  };
  const metaInbox = {
    recordThreadEvent: jest.fn().mockResolvedValue(undefined),
    sendSystemText: jest.fn().mockResolvedValue(undefined),
  };
  const conversationBootstrap = {
    decideForFirstIncoming: jest.fn().mockResolvedValue(
      shouldWelcome
        ? {
            shouldWelcome: true,
            welcomeText: 'Bienvenido!',
            reason: 'configured',
          }
        : { shouldWelcome: false, reason: 'disabled_by_config' },
    ),
  };
  const marketplaceImageSyncGateway = {
    syncImage: jest.fn().mockResolvedValue(undefined),
  };
  const whatsappAdImageSyncGateway = {
    syncImages: jest.fn().mockResolvedValue(undefined),
  };

  const module = await Test.createTestingModule({
    providers: [
      IncomingMessagePersistenceService,
      { provide: PrismaService, useValue: prisma },
      { provide: WEBSOCKET_NOTIFIER_GATEWAY, useValue: websocketNotifier },
      { provide: META_INBOX_GATEWAY, useValue: metaInbox },
      {
        provide: ConversationBootstrapService,
        useValue: conversationBootstrap,
      },
      {
        provide: MessageNormalizerService,
        useValue: buildNormalizer(normalizerOverrides),
      },
      {
        provide: IntegrationConfigService,
        useValue: buildIntegrationConfig(simplificaEnabled),
      },
      {
        provide: FCA_MARKETPLACE_IMAGE_SYNC_GATEWAY,
        useValue: marketplaceImageSyncGateway,
      },
      {
        provide: WHATSAPP_AD_IMAGE_SYNC_GATEWAY,
        useValue: whatsappAdImageSyncGateway,
      },
      IncomingLeadRepository,
      IncomingMessagePersistenceRepository,
    ],
  }).compile();

  return {
    service: module.get(IncomingMessagePersistenceService),
    websocketNotifier,
    metaInbox,
    conversationBootstrap,
    marketplaceImageSyncGateway,
    whatsappAdImageSyncGateway,
  };
}

// Extrae el attentionMode pasado como $10 al SQL de upsertThreadRecord.
// args[0]=SQL string, args[1..9]=$1–$9, args[10]=$10 (attention_mode).
// Para BASE_ENV (META/PAGE) no hay upsertWhatsappContactFromIncoming, así que
// $executeRawUnsafe[0] es siempre la llamada de upsertThreadRecord.
function capturedAttentionMode(prisma: PrismaMock): string {
  const calls = prisma.$executeRawUnsafe.mock.calls;
  expect(calls.length).toBeGreaterThanOrEqual(1);
  return calls[0][10];
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('IncomingMessagePersistenceService', () => {
  afterEach(() => jest.clearAllMocks());
  afterAll(() => {
    jest.restoreAllMocks();
  });

  // ── Deduplicación ─────────────────────────────────────────────────────────────
  describe('deduplicación de eventos', () => {
    it('retorna inserted:false, repara DB y no emite efectos externos cuando el evento es duplicado', async () => {
      const prisma = buildPrisma();
      prisma.$queryRawUnsafe.mockResolvedValue([]);

      const { service, websocketNotifier, metaInbox } =
        await buildService(prisma);

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result).toEqual({ inserted: false, primedFirstDelegate: false });
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).not.toHaveBeenCalled();
      expect(metaInbox.recordThreadEvent).toHaveBeenCalledTimes(1);
      expect(
        prisma.$executeRawUnsafe.mock.calls.some(([sql]) =>
          String(sql).includes('INSERT INTO threads'),
        ),
      ).toBe(true);
      expect(
        websocketNotifier.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
      expect(websocketNotifier.notificarGlobito).not.toHaveBeenCalled();
    });

    it('retorna inserted:true y notifica cuando el evento es nuevo (thread existente)', async () => {
      const prisma = buildPrisma();

      const { service, websocketNotifier, metaInbox } =
        await buildService(prisma);

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result).toEqual({ inserted: true, primedFirstDelegate: false });
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).toHaveBeenCalledTimes(1);
      expect(
        websocketNotifier.notificarMetaInboxThreadUpsert,
      ).toHaveBeenCalledTimes(1);
      expect(metaInbox.recordThreadEvent).toHaveBeenCalledTimes(1);
    });

    it('hace rollback transaccional y no emite efectos externos si falla thread_event', async () => {
      const prisma = buildPrisma();
      const { service, websocketNotifier, metaInbox } =
        await buildService(prisma);
      metaInbox.recordThreadEvent.mockRejectedValueOnce(
        new Error('thread_event failed'),
      );

      await expect(service.persistMessageSession(BASE_ENV)).rejects.toThrow(
        'thread_event failed',
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).not.toHaveBeenCalled();
      expect(
        websocketNotifier.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
      expect(websocketNotifier.notificarGlobito).not.toHaveBeenCalled();
      expect(metaInbox.sendSystemText).not.toHaveBeenCalled();
    });

    it('mensaje existente y thread faltante: repara threads/thread_events sin efectos externos', async () => {
      const prisma = buildPrisma();
      prisma.threads.findFirst.mockResolvedValue(null);
      prisma.thread_messages.findFirst.mockResolvedValue({
        session_id: 'META:PAGE:56912345678',
      });
      prisma.$queryRawUnsafe.mockResolvedValue([]);

      const { service, websocketNotifier, metaInbox } =
        await buildService(prisma);

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result).toEqual({ inserted: false, primedFirstDelegate: false });
      expect(
        prisma.$executeRawUnsafe.mock.calls.some(([sql]) =>
          String(sql).includes('INSERT INTO threads'),
        ),
      ).toBe(true);
      expect(metaInbox.recordThreadEvent).toHaveBeenCalledTimes(1);
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).not.toHaveBeenCalled();
    });

    it('mensaje y thread existentes, evento faltante: reintenta thread_event sin efectos externos duplicados', async () => {
      const prisma = buildPrisma();
      prisma.$queryRawUnsafe.mockResolvedValue([]);

      const { service, websocketNotifier, metaInbox } =
        await buildService(prisma);

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.inserted).toBe(false);
      expect(metaInbox.recordThreadEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          dedupeKey: `MESSAGE_INCOMING:${BASE_ENV.externalEventId}`,
        }),
        prisma,
      );
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).not.toHaveBeenCalled();
      expect(
        websocketNotifier.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });

    it('estado completo existente: no duplica WebSocket, globito ni saludo bootstrap', async () => {
      const prisma = buildPrisma();
      prisma.$queryRawUnsafe.mockResolvedValue([]);

      const { service, websocketNotifier, metaInbox } = await buildService(
        prisma,
        { shouldWelcome: true },
      );

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result).toEqual({ inserted: false, primedFirstDelegate: false });
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).not.toHaveBeenCalled();
      expect(
        websocketNotifier.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
      expect(websocketNotifier.notificarGlobito).not.toHaveBeenCalled();
      expect(metaInbox.sendSystemText).not.toHaveBeenCalled();
    });

    it('retry antiguo no puede sobrescribir estado reciente del thread por la semántica del upsert', async () => {
      const prisma = buildPrisma();
      prisma.$queryRawUnsafe.mockResolvedValue([]);

      const { service } = await buildService(prisma);

      await service.persistMessageSession({
        ...BASE_ENV,
        occurredAt: '2024-01-01T10:00:00.000Z',
        payload: { message: { mid: 'mid-old', text: 'Mensaje antiguo' } },
      });

      const upsertSql = prisma.$executeRawUnsafe.mock.calls.find(([sql]) =>
        String(sql).includes('INSERT INTO threads'),
      )?.[0] as string;

      expect(upsertSql).toContain(
        'EXCLUDED.last_message_at >= threads.last_message_at',
      );
      expect(upsertSql).toContain('GREATEST');
    });

    it('preserva externalEventId al notificar WebSocket para BAILEYS/WHATSAPP', async () => {
      const prisma = buildPrisma();
      const { service, websocketNotifier } = await buildService(prisma, {
        normalizerOverrides: {
          normalizeWhatsappIdentity: jest.fn().mockReturnValue({
            pnJid: '56912345678@s.whatsapp.net',
            lidJid: null,
            preferredBlockJid: '56912345678@s.whatsapp.net',
          }),
        },
      });
      const env: IncomingMessageEnvelope = {
        ...BASE_ENV,
        externalEventId: 'evt-baileys-001',
        provider: 'BAILEYS',
        objectType: 'WHATSAPP',
        actorExternalId: '56912345678@s.whatsapp.net',
        payload: {
          message: { mid: 'wamid-001', text: 'Hola desde WA' },
        },
      };

      await service.persistMessageSession(env);

      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          objectType: 'WHATSAPP',
          externalEventId: 'evt-baileys-001',
          messageExternalId: 'wamid-001',
        }),
      );
    });

    it('preserva externalEventId al notificar WebSocket para FCA/FACEBOOK', async () => {
      const prisma = buildPrisma();
      const { service, websocketNotifier } = await buildService(prisma);
      const env: IncomingMessageEnvelope = {
        ...BASE_ENV,
        externalEventId: 'evt-fca-001',
        provider: 'FCA',
        objectType: 'FACEBOOK',
        actorExternalId: '61591868876502',
        sessionKey: 'agora-core-2',
        payload: {
          message: { mid: 'mid-fca-001', text: 'Hola desde FCA' },
        },
      };

      await service.persistMessageSession(env);

      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          objectType: 'FACEBOOK',
          externalEventId: 'evt-fca-001',
          messageExternalId: 'mid-fca-001',
        }),
      );
    });
  });

  describe('ingestión durable de imágenes Marketplace FCA', () => {
    const FCA_ENV: IncomingMessageEnvelope = {
      ...BASE_ENV,
      externalEventId: 'evt-fca-001',
      provider: 'FCA',
      objectType: 'FACEBOOK',
      actorExternalId: '61591868876502',
      payload: {
        message: { mid: 'mid-fca-001', text: 'hola marketplace' },
        marketplace: {
          sourceId: 'listing-1',
          title: 'Articulo',
          itemUrl: 'https://facebook.example/item/1',
          imageUrl: 'https://cdn.facebook.example/item/1.jpg',
        },
      },
    };
    it('delegá la sincronización durable post-commit al gateway dedicado', async () => {
      const prisma = buildPrisma();
      const { service, marketplaceImageSyncGateway } =
        await buildService(prisma);

      await service.persistMessageSession(FCA_ENV);

      expect(marketplaceImageSyncGateway.syncImage).toHaveBeenCalledWith(
        'listing-1',
        'https://cdn.facebook.example/item/1.jpg',
      );
    });

    it('no intenta sincronizar imagen si el mensaje quedó como duplicado', async () => {
      const prisma = buildPrisma();
      prisma.$queryRawUnsafe.mockResolvedValue([]);
      const { service, marketplaceImageSyncGateway } =
        await buildService(prisma);

      await service.persistMessageSession(FCA_ENV);

      expect(marketplaceImageSyncGateway.syncImage).not.toHaveBeenCalled();
    });

    it('marca el thread FCA como seller-only cuando entra el evento "abandonó el grupo"', async () => {
      const prisma = buildPrisma();
      const { service } = await buildService(prisma, {
        normalizerOverrides: {
          resolveVisibleContentText: jest
            .fn()
            .mockReturnValue('Juan Esteban abandonó el grupo.'),
        },
      });

      await service.persistMessageSession({
        ...FCA_ENV,
        externalEventId: 'evt-fca-left-001',
        payload: {
          message: {
            mid: 'mid-fca-left-001',
            text: 'Juan Esteban abandonó el grupo.',
          },
        },
      });

      const threadUpsertCall = prisma.$executeRawUnsafe.mock.calls.find(
        ([sql]) => String(sql).includes('INSERT INTO threads'),
      );
      expect(threadUpsertCall).toBeDefined();
      const threadMetadataJson = threadUpsertCall?.[9];
      expect(JSON.parse(threadMetadataJson)).toMatchObject({
        fca: {
          remoteParticipantReachable: false,
          channelCapability: 'SELLER_ONLY',
          remoteParticipantLeftAt: FCA_ENV.occurredAt,
          lastObservedEventType: 'participant_left',
          lastObservedEventText: 'Juan Esteban abandonó el grupo.',
        },
      });
    });

    it('mantiene el thread FCA como bilateral para mensajes entrantes normales', async () => {
      const prisma = buildPrisma();
      const { service } = await buildService(prisma);

      await service.persistMessageSession(FCA_ENV);

      const threadUpsertCall = prisma.$executeRawUnsafe.mock.calls.find(
        ([sql]) => String(sql).includes('INSERT INTO threads'),
      );
      expect(threadUpsertCall).toBeDefined();
      const threadMetadataJson = threadUpsertCall?.[9];
      expect(JSON.parse(threadMetadataJson)).toMatchObject({
        fca: {
          remoteParticipantReachable: true,
          channelCapability: 'BILATERAL',
          remoteParticipantLeftAt: null,
          lastObservedEventType: 'message_or_system',
          lastObservedEventText: 'Hola',
        },
      });
    });
  });

  describe('ingestión durable de imágenes WhatsApp Ads', () => {
    const WA_AD_ENV: IncomingMessageEnvelope = {
      ...BASE_ENV,
      externalEventId: 'evt-wa-ad-001',
      objectType: 'WHATSAPP',
      payload: {
        message: { mid: 'mid-wa-ad-001', text: 'hola anuncio' },
        wa: {
          adContext: {
            sourceId: 'wa-ad-1',
            title: 'Anuncio WhatsApp',
            sourceUrl: 'https://facebook.example/ad/1',
            thumbnailUrl:
              'https://z-p3-scontent.fscl31-1.fna.fbcdn.net/thumb.jpg',
            originalImageUrl:
              'https://z-p3-scontent.fscl31-1.fna.fbcdn.net/original.jpg',
          },
        },
      },
    };

    it('delegá la sincronización durable post-commit al gateway dedicado', async () => {
      const prisma = buildPrisma();
      const { service, whatsappAdImageSyncGateway } = await buildService(
        prisma,
        {
          normalizerOverrides: {
            normalizeExternalAdContext: jest.fn().mockReturnValue({
              sourceId: 'wa-ad-1',
              title: 'Anuncio WhatsApp',
              sourceUrl: 'https://facebook.example/ad/1',
              thumbnailUrl:
                'https://z-p3-scontent.fscl31-1.fna.fbcdn.net/thumb.jpg',
              originalImageUrl:
                'https://z-p3-scontent.fscl31-1.fna.fbcdn.net/original.jpg',
            }),
            normalizeWhatsappIdentity: jest.fn().mockReturnValue({
              pnJid: '56912345678@s.whatsapp.net',
              lidJid: null,
              preferredBlockJid: '56912345678@s.whatsapp.net',
            }),
          },
        },
      );

      await service.persistMessageSession(WA_AD_ENV);

      expect(whatsappAdImageSyncGateway.syncImages).toHaveBeenCalledWith({
        sourceId: 'wa-ad-1',
        originalImageUrl:
          'https://z-p3-scontent.fscl31-1.fna.fbcdn.net/original.jpg',
        thumbnailUrl: 'https://z-p3-scontent.fscl31-1.fna.fbcdn.net/thumb.jpg',
      });
    });

    it('también reintenta la sincronización durable cuando el mensaje ya existe', async () => {
      const prisma = buildPrisma();
      prisma.$queryRawUnsafe.mockResolvedValue([]);
      const { service, whatsappAdImageSyncGateway } = await buildService(
        prisma,
        {
          normalizerOverrides: {
            normalizeExternalAdContext: jest.fn().mockReturnValue({
              sourceId: 'wa-ad-1',
              title: 'Anuncio WhatsApp',
              sourceUrl: 'https://facebook.example/ad/1',
              thumbnailUrl:
                'https://z-p3-scontent.fscl31-1.fna.fbcdn.net/thumb.jpg',
              originalImageUrl:
                'https://z-p3-scontent.fscl31-1.fna.fbcdn.net/original.jpg',
            }),
            normalizeWhatsappIdentity: jest.fn().mockReturnValue({
              pnJid: '56912345678@s.whatsapp.net',
              lidJid: null,
              preferredBlockJid: '56912345678@s.whatsapp.net',
            }),
          },
        },
      );

      await service.persistMessageSession(WA_AD_ENV);

      expect(whatsappAdImageSyncGateway.syncImages).toHaveBeenCalledTimes(1);
    });
  });

  // ── Sin actor existente ────────────────────────────────────────────────────────
  describe('sin actor existente (primer mensaje, sin threads ni historial previo)', () => {
    function freshActor() {
      const p = buildPrisma();
      p.threads.findFirst.mockResolvedValue(null);
      p.thread_messages.findFirst.mockResolvedValue(null);
      return p;
    }

    it('INCOMING + simplifica desactivado → primedFirstDelegate:true, attentionMode HUMAN', async () => {
      const prisma = freshActor();
      const { service } = await buildService(prisma, {
        simplificaEnabled: false,
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result).toEqual({ inserted: true, primedFirstDelegate: true });
      expect(capturedAttentionMode(prisma)).toBe('HUMAN');
    });

    it('INCOMING + simplifica activado → primedFirstDelegate:true, attentionMode SIMPLIFICA', async () => {
      const prisma = freshActor();
      const { service } = await buildService(prisma, {
        simplificaEnabled: true,
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result).toEqual({ inserted: true, primedFirstDelegate: true });
      expect(capturedAttentionMode(prisma)).toBe('SIMPLIFICA');
    });

    // Fase B (2026-08-01, "salida de N8N"): OUTGOING ya no tiene un modo
    // hardcodeado propio — sigue la misma regla que INCOMING
    // (simplifica_enabled ? SIMPLIFICA : HUMAN). Solo importa en el INSERT
    // inicial de un hilo (un agente escribiendo primero a un contacto
    // nuevo) — ver incoming-message-persistence.service.ts's propio
    // comentario.
    it('OUTGOING sigue la misma regla que INCOMING (sin precedencia especial)', async () => {
      const prisma = freshActor();
      const { service } = await buildService(prisma, {
        simplificaEnabled: true,
        normalizerOverrides: {
          resolveDirection: jest.fn().mockReturnValue('OUTGOING'),
        },
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.primedFirstDelegate).toBe(false);
      expect(capturedAttentionMode(prisma)).toBe('SIMPLIFICA');
    });

    it('invoca decideForFirstIncoming con provider y objectType correctos', async () => {
      const prisma = freshActor();
      const { service, conversationBootstrap } = await buildService(prisma);

      await service.persistMessageSession(BASE_ENV);

      expect(conversationBootstrap.decideForFirstIncoming).toHaveBeenCalledWith(
        expect.objectContaining({ provider: 'META', objectType: 'PAGE' }),
      );
    });

    it('envía saludo cuando shouldWelcome:true', async () => {
      const prisma = freshActor();
      const { service, metaInbox } = await buildService(prisma, {
        shouldWelcome: true,
      });

      await service.persistMessageSession(BASE_ENV);

      expect(metaInbox.sendSystemText).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'Bienvenido!' }),
      );
    });
  });

  // ── Actor con historial previo pero sin thread activo ─────────────────────────
  describe('actor con historial previo pero sin thread activo', () => {
    function priorMsgsOnly() {
      const p = buildPrisma();
      p.threads.findFirst.mockResolvedValue(null);
      p.thread_messages.findFirst.mockResolvedValue({
        session_id: 'META:PAGE:56912345678',
      });
      return p;
    }

    it('INCOMING + simplifica desactivado → primedFirstDelegate:false, attentionMode HUMAN', async () => {
      const prisma = priorMsgsOnly();
      const { service } = await buildService(prisma, {
        simplificaEnabled: false,
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.inserted).toBe(true);
      expect(result.primedFirstDelegate).toBe(false);
      expect(capturedAttentionMode(prisma)).toBe('HUMAN');
    });

    it('INCOMING + simplifica activado → primedFirstDelegate:false, attentionMode SIMPLIFICA', async () => {
      const prisma = priorMsgsOnly();
      const { service } = await buildService(prisma, {
        simplificaEnabled: true,
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.primedFirstDelegate).toBe(false);
      expect(capturedAttentionMode(prisma)).toBe('SIMPLIFICA');
    });

    it('no invoca decideForFirstIncoming cuando hay historial previo', async () => {
      const prisma = priorMsgsOnly();
      const { service, conversationBootstrap } = await buildService(prisma);

      await service.persistMessageSession(BASE_ENV);

      expect(
        conversationBootstrap.decideForFirstIncoming,
      ).not.toHaveBeenCalled();
    });
  });

  // ── Actor con hilo ARCHIVED ───────────────────────────────────────────────────
  describe('actor con hilo ARCHIVED', () => {
    function archivedThread() {
      const p = buildPrisma();
      p.threads.findFirst.mockResolvedValue(ARCHIVED_THREAD);
      return p;
    }

    it('INCOMING + simplifica desactivado → primedFirstDelegate:false, attentionMode HUMAN', async () => {
      const prisma = archivedThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: false,
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.inserted).toBe(true);
      expect(result.primedFirstDelegate).toBe(false);
      expect(capturedAttentionMode(prisma)).toBe('HUMAN');
    });

    it('INCOMING + simplifica activado → primedFirstDelegate:false, attentionMode SIMPLIFICA', async () => {
      const prisma = archivedThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: true,
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.primedFirstDelegate).toBe(false);
      expect(capturedAttentionMode(prisma)).toBe('SIMPLIFICA');
    });

    it('OUTGOING sigue la misma regla que INCOMING (sin precedencia especial)', async () => {
      const prisma = archivedThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: true,
        normalizerOverrides: {
          resolveDirection: jest.fn().mockReturnValue('OUTGOING'),
        },
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.primedFirstDelegate).toBe(false);
      expect(capturedAttentionMode(prisma)).toBe('SIMPLIFICA');
    });

    it('INCOMING no reabre ARCHIVED: la reapertura del upsert queda limitada a CLOSED', async () => {
      const prisma = archivedThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: false,
      });

      await service.persistMessageSession(BASE_ENV);

      const upsertSql = prisma.$executeRawUnsafe.mock.calls[0][0] as string;
      expect(upsertSql).toContain("threads.thread_status = 'CLOSED'");
      expect(upsertSql).not.toContain("threads.thread_status = 'ARCHIVED'");
      expect(upsertSql).not.toContain('archived_at = CASE');
    });
  });

  // ── Actor con hilo OPEN ───────────────────────────────────────────────────────
  describe('actor con hilo OPEN', () => {
    function openThread() {
      const p = buildPrisma();
      p.threads.findFirst.mockResolvedValue(OPEN_THREAD);
      return p;
    }

    it('INCOMING + simplifica desactivado → primedFirstDelegate:false, attentionMode HUMAN', async () => {
      const prisma = openThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: false,
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.inserted).toBe(true);
      expect(result.primedFirstDelegate).toBe(false);
      expect(capturedAttentionMode(prisma)).toBe('HUMAN');
    });

    it('INCOMING + simplifica activado → primedFirstDelegate:false, attentionMode SIMPLIFICA', async () => {
      const prisma = openThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: true,
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.primedFirstDelegate).toBe(false);
      expect(capturedAttentionMode(prisma)).toBe('SIMPLIFICA');
    });

    it('OUTGOING + simplifica desactivado → attentionMode HUMAN (sin precedencia especial)', async () => {
      const prisma = openThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: false,
        normalizerOverrides: {
          resolveDirection: jest.fn().mockReturnValue('OUTGOING'),
        },
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.primedFirstDelegate).toBe(false);
      expect(capturedAttentionMode(prisma)).toBe('HUMAN');
    });

    it('no invoca decideForFirstIncoming cuando el hilo ya existe', async () => {
      const prisma = openThread();
      const { service, conversationBootstrap } = await buildService(prisma);

      await service.persistMessageSession(BASE_ENV);

      expect(
        conversationBootstrap.decideForFirstIncoming,
      ).not.toHaveBeenCalled();
    });
  });

  // ── Actor con hilo CLOSED (reapertura con nuevo sessionId) ────────────────────
  describe('actor con hilo CLOSED (INCOMING genera nuevo sessionId)', () => {
    function closedThread() {
      const p = buildPrisma();
      p.threads.findFirst.mockResolvedValue(CLOSED_THREAD);
      return p;
    }

    it('primedFirstDelegate:true y el sessionId reabierto es estable por externalEventId', async () => {
      const prisma = closedThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: false,
      });

      const result = await service.persistMessageSession(BASE_ENV);

      expect(result.inserted).toBe(true);
      expect(result.primedFirstDelegate).toBe(true);

      const sessionIdArg: string = prisma.$queryRawUnsafe.mock.calls[0][1];
      expect(sessionIdArg).toMatch(/^META:PAGE:56912345678:[a-f0-9]{24}$/);
    });

    it('retry idéntico sobre hilo CLOSED reutiliza el mismo sessionId reabierto', async () => {
      const prisma = closedThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: false,
      });

      await service.persistMessageSession(BASE_ENV);
      await service.persistMessageSession(BASE_ENV);

      const firstSessionIdArg: string = prisma.$queryRawUnsafe.mock.calls[0][1];
      const secondSessionIdArg: string =
        prisma.$queryRawUnsafe.mock.calls[1][1];

      expect(firstSessionIdArg).toBe(secondSessionIdArg);
    });

    it('INCOMING + simplifica desactivado → attentionMode HUMAN', async () => {
      const prisma = closedThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: false,
      });

      await service.persistMessageSession(BASE_ENV);

      expect(capturedAttentionMode(prisma)).toBe('HUMAN');
    });

    it('INCOMING + simplifica activado → attentionMode SIMPLIFICA', async () => {
      const prisma = closedThread();
      const { service } = await buildService(prisma, {
        simplificaEnabled: true,
      });

      await service.persistMessageSession(BASE_ENV);

      expect(capturedAttentionMode(prisma)).toBe('SIMPLIFICA');
    });
  });

  // ── handlePageEcho ────────────────────────────────────────────────────────────
  describe('handlePageEcho', () => {
    it('retorna sin consultar BD ni notificar cuando no hay recipientId en el payload', async () => {
      const prisma = buildPrisma();
      const { service, websocketNotifier } = await buildService(prisma);
      const env: IncomingMessageEnvelope = { ...BASE_ENV, payload: {} };

      await service.handlePageEcho(env);

      expect(prisma.threads.findFirst).not.toHaveBeenCalled();
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).not.toHaveBeenCalled();
    });

    it('retorna sin notificar cuando no existe thread para el recipient', async () => {
      const prisma = buildPrisma();
      prisma.threads.findFirst.mockResolvedValue(null);

      const { service, websocketNotifier } = await buildService(prisma);
      const env: IncomingMessageEnvelope = {
        ...BASE_ENV,
        payload: { recipientId: '56900000000' },
      };

      await service.handlePageEcho(env);

      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).not.toHaveBeenCalled();
    });

    it('inserta echo y notifica cuando existe thread para el recipient', async () => {
      const prisma = buildPrisma();
      prisma.threads.findFirst.mockResolvedValue({
        session_id: 'META:PAGE:56900000000',
      });
      prisma.$queryRawUnsafe.mockResolvedValue([
        { externalEventId: 'evt-echo-001' },
      ]);

      const { service, websocketNotifier } = await buildService(prisma);
      const env: IncomingMessageEnvelope = {
        ...BASE_ENV,
        payload: {
          recipientId: '56900000000',
          message: { mid: 'mid-echo-001', text: 'Echo' },
        },
      };

      await service.handlePageEcho(env);

      expect(prisma.$queryRawUnsafe).toHaveBeenCalled();
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).toHaveBeenCalledTimes(1);
      expect(
        websocketNotifier.notificarMetaInboxThreadUpsert,
      ).toHaveBeenCalledTimes(1);
    });

    it('repara thread/event en duplicate echo y no notifica externo', async () => {
      const prisma = buildPrisma();
      prisma.threads.findFirst.mockResolvedValue({
        session_id: 'META:PAGE:56900000000',
      });
      prisma.$queryRawUnsafe.mockResolvedValue([]);

      const { service, websocketNotifier, metaInbox } =
        await buildService(prisma);
      const env: IncomingMessageEnvelope = {
        ...BASE_ENV,
        payload: {
          recipientId: '56900000000',
          message: { mid: 'mid-echo-001', text: 'Echo' },
        },
      };

      await service.handlePageEcho(env);

      expect(metaInbox.recordThreadEvent).toHaveBeenCalledTimes(1);
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).not.toHaveBeenCalled();
      expect(
        websocketNotifier.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });

    it('hace rollback transaccional equivalente si falla thread_event en page echo', async () => {
      const prisma = buildPrisma();
      prisma.threads.findFirst.mockResolvedValue({
        session_id: 'META:PAGE:56900000000',
      });
      prisma.$queryRawUnsafe.mockResolvedValue([
        { externalEventId: 'evt-echo-001' },
      ]);

      const { service, websocketNotifier, metaInbox } =
        await buildService(prisma);
      metaInbox.recordThreadEvent.mockRejectedValueOnce(
        new Error('thread_event failed'),
      );
      const env: IncomingMessageEnvelope = {
        ...BASE_ENV,
        payload: {
          recipientId: '56900000000',
          message: { mid: 'mid-echo-001', text: 'Echo' },
        },
      };

      await expect(service.handlePageEcho(env)).rejects.toThrow(
        'thread_event failed',
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(
        websocketNotifier.notificarMetaInboxMessageNew,
      ).not.toHaveBeenCalled();
      expect(
        websocketNotifier.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });
  });
});
