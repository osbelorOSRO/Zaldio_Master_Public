import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Q_QUEUE_SLA } from '../../queues/queues.constants';
import {
  ThreadService,
  ThreadRow,
  ThreadControlSnapshot,
} from './thread.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { WEBSOCKET_NOTIFIER_GATEWAY } from '../../websocket-notifier/interfaces/websocket-notifier-gateway.interface';
import { ThreadEventService } from './thread-event.service';
import { CacheService } from '../../cache/cache.service';
import { SessionsService } from '../../accesos/sessions/sessions.service';
import { ThreadAssignmentService } from './thread-assignment.service';
import { ThreadAssignmentRepository } from '../repositories/thread-assignment.repository';
import { ThreadSlaSchedulerService } from './thread-sla-scheduler.service';
import { ThreadQueryService } from './thread-query.service';
import { ThreadNotificationService } from './thread-notification.service';
import { ThreadAssignmentUseCase } from './thread-assignment-usecase.service';
import { ThreadControlUseCase } from './thread-control-usecase.service';
import { ThreadRepository } from '../repositories/thread.repository';

// ─── Helpers ────────────────────────────────────────────────────────────────

const makeThreadRow = (overrides: Partial<ThreadRow> = {}): ThreadRow => ({
  threadId: 'thread-uuid-1',
  sessionId: 'sess-001',
  actorExternalId: '56912345678@s.whatsapp.net',
  objectType: 'WHATSAPP',
  sourceChannel: 'baileys_whatsapp',
  threadStatus: 'OPEN',
  attentionMode: 'HUMAN',
  threadStage: 'inicio',
  assignedUserId: null,
  assignedUsername: null,
  assignedDisplayName: null,
  assignedAt: null,
  assignmentSource: null,
  lastAssignedUserId: null,
  queueEnteredAt: null,
  metadata: { wa: { recipientPhone: '56911111111' } },
  displayName: 'Test User',
  firstName: null,
  lastName: null,
  phone: '+56912345678',
  rut: null,
  address: null,
  email: null,
  notes: null,
  city: null,
  region: null,
  comuna: null,
  whatsappBlockStatus: null,
  whatsappBlockUpdatedAt: null,
  whatsappBlockJidUsed: null,
  actorScore: null,
  actorLifecycleState: null,
  actorLifecycleUpdatedAt: null,
  lastMessageText: null,
  lastDirection: 'INCOMING',
  lastMessageAt: new Date('2024-01-15T10:00:00Z'),
  ...overrides,
});

const makeSnapshot = (
  overrides: Partial<ThreadControlSnapshot> = {},
): ThreadControlSnapshot => ({
  threadId: 'thread-uuid-1',
  sessionId: 'sess-001',
  actorExternalId: '56912345678@s.whatsapp.net',
  objectType: 'WHATSAPP',
  sourceChannel: 'baileys_whatsapp',
  threadStatus: 'OPEN',
  attentionMode: 'BOT',
  threadStage: 'inicio',
  assignedUserId: null,
  assignedUsername: null,
  assignedDisplayName: null,
  assignedAt: null,
  assignmentSource: null,
  lastAssignedUserId: null,
  queueEnteredAt: null,
  stageControl: null,
  lastMessageText: null,
  lastDirection: 'INCOMING',
  lastMessageAt: new Date('2024-01-15T10:00:00Z'),
  ...overrides,
});

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockPrisma = {
  $queryRawUnsafe: jest.fn(),
  $executeRawUnsafe: jest.fn(),
  $transaction: jest.fn(),
  meta_inbox_contacts: { findUnique: jest.fn() },
  threads: { findFirst: jest.fn(), upsert: jest.fn(), count: jest.fn() },
};

const mockWebsocket = {
  notificarMetaInboxThreadUpsert: jest.fn(),
};

const mockThreadEvent = {
  recordThreadEvent: jest.fn(),
};

const mockSessions = {
  listarUsuariosDisponibles: jest.fn(),
};

const mockCache = {
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
};

const mockQueueSla = {
  add: jest.fn(),
};

// ─── Setup ───────────────────────────────────────────────────────────────────

async function buildService(): Promise<ThreadService> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [
      ThreadService,
      ThreadRepository,
      ThreadQueryService,
      ThreadNotificationService,
      ThreadAssignmentUseCase,
      ThreadControlUseCase,
      ThreadAssignmentService,
      ThreadAssignmentRepository,
      ThreadSlaSchedulerService,
      { provide: PrismaService, useValue: mockPrisma },
      { provide: WEBSOCKET_NOTIFIER_GATEWAY, useValue: mockWebsocket },
      { provide: ThreadEventService, useValue: mockThreadEvent },
      { provide: SessionsService, useValue: mockSessions },
      { provide: CacheService, useValue: mockCache },
      { provide: getQueueToken(Q_QUEUE_SLA), useValue: mockQueueSla },
    ],
  }).compile();
  return module.get(ThreadService);
}

describe('ThreadService', () => {
  let svc: ThreadService;

  beforeAll(async () => {
    svc = await buildService();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    mockPrisma.$executeRawUnsafe.mockResolvedValue(1);
    mockPrisma.$transaction.mockImplementation(async (fn: any) =>
      fn(mockPrisma),
    );
    mockThreadEvent.recordThreadEvent.mockResolvedValue(undefined);
    mockWebsocket.notificarMetaInboxThreadUpsert.mockResolvedValue(undefined);
    mockSessions.listarUsuariosDisponibles.mockResolvedValue([]);
    mockCache.get.mockImplementation(async (key: string) => {
      if (key === 'thread:assignment-settings') {
        return {
          id: 1,
          mode: 'round_robin',
          assignmentScope: 'by_phone_access',
          allowReassignment: true,
          autoAssignOnHuman: true,
          stickyAssignment: false,
          timezone: 'America/Santiago',
          maxOpenThreadsPerUser: null,
          queueWarningMinutes: 10,
          queueCriticalMinutes: 30,
          updatedAt: new Date().toISOString(),
          schedule: [],
        };
      }
      return undefined;
    });
    mockCache.set.mockResolvedValue(undefined);
    mockCache.del.mockResolvedValue(undefined);
    mockQueueSla.add.mockResolvedValue(undefined);
  });

  // ──────────────────────────────────────────────
  // listThreads()
  // ──────────────────────────────────────────────

  describe('listThreads()', () => {
    it('pasa los parámetros calculados a $queryRawUnsafe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await svc.listThreads({ limit: 20, offset: 10, includeClosed: false });
      const sql: string = mockPrisma.$queryRawUnsafe.mock.calls[0][0];
      expect(sql).toContain('LIMIT 20');
      expect(sql).toContain('OFFSET 10');
      expect(sql).toContain("thread_status <> 'CLOSED'");
    });

    it('clampea limit al máximo de 200', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await svc.listThreads({ limit: 999 });
      const sql: string = mockPrisma.$queryRawUnsafe.mock.calls[0][0];
      expect(sql).toContain('LIMIT 200');
    });

    it('clampea limit al mínimo de 1', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await svc.listThreads({ limit: 0 });
      const sql: string = mockPrisma.$queryRawUnsafe.mock.calls[0][0];
      expect(sql).toContain('LIMIT 1');
    });

    it('usa limit 50 por defecto cuando no se especifica', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await svc.listThreads({});
      const sql: string = mockPrisma.$queryRawUnsafe.mock.calls[0][0];
      expect(sql).toContain('LIMIT 50');
    });

    it('usa offset 0 cuando se pasa negativo', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await svc.listThreads({ offset: -5 });
      const sql: string = mockPrisma.$queryRawUnsafe.mock.calls[0][0];
      expect(sql).toContain('OFFSET 0');
    });

    it('incluye threads cerrados cuando includeClosed=true', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await svc.listThreads({ includeClosed: true });
      const sql: string = mockPrisma.$queryRawUnsafe.mock.calls[0][0];
      // includeClosed=true sin statusView → WHERE true (sin filtro de status)
      expect(sql).not.toContain("thread_status <> 'CLOSED'");
    });

    it('devuelve array de ThreadRow hidratado con metricas de cola', async () => {
      const rows = [makeThreadRow()];
      mockPrisma.$queryRawUnsafe.mockResolvedValue(rows);
      const result = await svc.listThreads({});
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject(rows[0]);
      expect(result[0]).toEqual(
        expect.objectContaining({
          queueBusinessAgeMs: expect.any(Number),
          queueAlertLevel: null,
          queueSlaRunning: false,
          queueSlaPaused: false,
        }),
      );
    });

    it('calcula queueAlertLevel con los umbrales configurados del tenant', async () => {
      mockCache.get.mockImplementation(async (key: string) => {
        if (key === 'thread:assignment-settings') {
          return {
            id: 1,
            mode: 'round_robin',
            assignmentScope: 'by_phone_access',
            allowReassignment: true,
            autoAssignOnHuman: true,
            stickyAssignment: false,
            timezone: 'America/Santiago',
            maxOpenThreadsPerUser: null,
            queueWarningMinutes: 5,
            queueCriticalMinutes: 20,
            updatedAt: new Date().toISOString(),
            schedule: [],
          };
        }
        return undefined;
      });

      const sixMinAgo = new Date(Date.now() - 6 * 60_000).toISOString();
      const twentyFiveMinAgo = new Date(Date.now() - 25 * 60_000).toISOString();
      const rows = [
        makeThreadRow({ sessionId: 'q-warn', queueEnteredAt: sixMinAgo }),
        makeThreadRow({
          sessionId: 'q-crit',
          queueEnteredAt: twentyFiveMinAgo,
        }),
      ];
      mockPrisma.$queryRawUnsafe.mockResolvedValue(rows);

      const result = await svc.listThreads({});

      // Con umbrales del tenant (5/20): 6 min => warning, 25 min => critical.
      // Con los defaults (10/30) ambos habrian sido null y warning.
      expect(result[0].queueAlertLevel).toBe('warning');
      expect(result[0].queueSlaRunning).toBe(true);
      expect(result[1].queueAlertLevel).toBe('critical');
    });

    it('usa vista segura para usuario no admin cuando no se especifica', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await svc.listThreads({
        user: { id: 7, username: 'agent.7', rol: 'agente', permisos: [] },
      });
      const sql: string = mockPrisma.$queryRawUnsafe.mock.calls[0][0];
      expect(sql).toContain('assigned_user_id = 7');
      expect(sql).toContain('FROM user_phone_access upa');
    });
  });

  // ──────────────────────────────────────────────
  // ensureWhatsappThreadForContact()
  // ──────────────────────────────────────────────

  describe('ensureWhatsappThreadForContact()', () => {
    const JID = '56912345678@s.whatsapp.net';

    it('lanza BadRequestException cuando el JID no termina en @s.whatsapp.net', async () => {
      await expect(
        svc.ensureWhatsappThreadForContact('56912345678'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('lanza BadRequestException cuando el contacto no existe en BD', async () => {
      mockPrisma.meta_inbox_contacts.findUnique.mockResolvedValue(null);
      await expect(
        svc.ensureWhatsappThreadForContact(JID),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    describe('ruta A — thread abierto existente', () => {
      it('reutiliza el thread abierto sin crear uno nuevo', async () => {
        mockPrisma.meta_inbox_contacts.findUnique.mockResolvedValue({
          actor_external_id: JID,
        });
        mockPrisma.threads.findFirst.mockResolvedValue({
          session_id: 'sess-existing',
        });
        mockPrisma.threads.count.mockResolvedValue(1);
        const existingRow = makeThreadRow({
          sessionId: 'sess-existing',
          threadStatus: 'OPEN',
        });
        mockPrisma.$queryRawUnsafe.mockResolvedValue([existingRow]);

        const result = await svc.ensureWhatsappThreadForContact(JID);

        expect(result.sessionId).toBe('sess-existing');
        expect(mockPrisma.threads.upsert).not.toHaveBeenCalled();
        expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
        expect(mockThreadEvent.recordThreadEvent).not.toHaveBeenCalled();
        expect(mockCache.del).not.toHaveBeenCalled();
        expect(
          mockWebsocket.notificarMetaInboxThreadUpsert,
        ).not.toHaveBeenCalled();
      });

      it('reactiva el thread ARCHIVED, registra THREAD_REOPENED y notifica post-commit', async () => {
        mockCache.get.mockImplementation(async (key: string) => {
          if (key === 'thread:assignment-settings') {
            return {
              id: 1,
              mode: 'round_robin',
              assignmentScope: 'by_phone_access',
              allowReassignment: true,
              autoAssignOnHuman: false,
              stickyAssignment: false,
              timezone: 'America/Santiago',
              maxOpenThreadsPerUser: null,
              queueWarningMinutes: 10,
              queueCriticalMinutes: 30,
              updatedAt: new Date().toISOString(),
              schedule: [],
            };
          }
          return undefined;
        });
        mockPrisma.meta_inbox_contacts.findUnique.mockResolvedValue({
          actor_external_id: JID,
        });
        mockPrisma.threads.findFirst.mockResolvedValue({
          session_id: 'sess-archived',
        });
        mockPrisma.threads.count.mockResolvedValue(1);
        const archivedRow = makeThreadRow({
          sessionId: 'sess-archived',
          threadStatus: 'ARCHIVED',
        });
        const reopenedRow = makeThreadRow({
          sessionId: 'sess-archived',
          threadStatus: 'OPEN',
          attentionMode: 'HUMAN',
        });
        mockPrisma.$queryRawUnsafe
          .mockResolvedValueOnce([{ actor_external_id: JID }])
          .mockResolvedValueOnce([archivedRow])
          .mockResolvedValueOnce([reopenedRow])
          .mockResolvedValueOnce([reopenedRow]);

        await svc.ensureWhatsappThreadForContact(JID);

        const updateSql: string = mockPrisma.$executeRawUnsafe.mock.calls[0][0];
        expect(updateSql).toContain("thread_status = 'ARCHIVED'");
        expect(mockThreadEvent.recordThreadEvent).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'THREAD_REOPENED',
            eventSource: 'HUMAN',
            fromValue: 'ARCHIVED',
            toValue: 'OPEN',
          }),
          mockPrisma,
        );
        expect(mockCache.del).toHaveBeenCalledWith(
          'thread:snapshot:sess-archived',
        );
        expect(mockCache.del).toHaveBeenCalledWith('thread:row:sess-archived');
        expect(
          mockWebsocket.notificarMetaInboxThreadUpsert,
        ).toHaveBeenCalledTimes(1);
      });
    });

    describe('ruta B — sin thread abierto pero con historial', () => {
      it('crea thread con sessionId estable cuando ya existe historial previo', async () => {
        mockPrisma.meta_inbox_contacts.findUnique.mockResolvedValue({
          actor_external_id: JID,
        });
        mockPrisma.threads.findFirst.mockResolvedValueOnce(null);
        mockPrisma.threads.count.mockResolvedValueOnce(1);
        const newRow = makeThreadRow({
          sessionId: `BAILEYS:WHATSAPP:${JID}:2`,
        });
        mockPrisma.$queryRawUnsafe.mockResolvedValue([newRow]);
        mockPrisma.threads.upsert.mockResolvedValue({});

        const result = await svc.ensureWhatsappThreadForContact(JID);

        expect(mockPrisma.threads.upsert).toHaveBeenCalledTimes(1);
        const upsertArg = mockPrisma.threads.upsert.mock.calls[0][0];
        expect(upsertArg.where.session_id).toBe(`BAILEYS:WHATSAPP:${JID}:2`);
        expect(result).toBeDefined();
      });

      it('en retry posterior reutiliza el OPEN creado y no abre otro thread', async () => {
        mockPrisma.meta_inbox_contacts.findUnique.mockResolvedValue({
          actor_external_id: JID,
        });
        mockCache.get.mockImplementation(async (key: string) => {
          if (key === 'thread:assignment-settings') {
            return {
              id: 1,
              mode: 'round_robin',
              assignmentScope: 'by_phone_access',
              allowReassignment: true,
              autoAssignOnHuman: false,
              stickyAssignment: false,
              timezone: 'America/Santiago',
              maxOpenThreadsPerUser: null,
              queueWarningMinutes: 10,
              queueCriticalMinutes: 30,
              updatedAt: new Date().toISOString(),
              schedule: [],
            };
          }
          return undefined;
        });
        mockPrisma.threads.findFirst.mockResolvedValueOnce(null);
        mockPrisma.threads.count.mockResolvedValueOnce(1);
        const createdRow = makeThreadRow({
          sessionId: `BAILEYS:WHATSAPP:${JID}:2`,
          threadStatus: 'OPEN',
        });
        mockPrisma.$queryRawUnsafe.mockResolvedValue([createdRow]);
        mockPrisma.threads.upsert.mockResolvedValue({});

        const first = await svc.ensureWhatsappThreadForContact(JID);

        mockPrisma.threads.findFirst.mockResolvedValueOnce({
          session_id: `BAILEYS:WHATSAPP:${JID}:2`,
        });
        mockPrisma.$queryRawUnsafe.mockResolvedValue([createdRow]);

        const second = await svc.ensureWhatsappThreadForContact(JID);

        expect(first.sessionId).toBe(`BAILEYS:WHATSAPP:${JID}:2`);
        expect(second.sessionId).toBe(`BAILEYS:WHATSAPP:${JID}:2`);
        expect(mockPrisma.threads.upsert).toHaveBeenCalledTimes(1);
      });
    });

    describe('ruta C — sin historial previo', () => {
      it('crea thread con sessionId base cuando no existe ningún thread previo', async () => {
        mockPrisma.meta_inbox_contacts.findUnique.mockResolvedValue({
          actor_external_id: JID,
        });
        mockPrisma.threads.findFirst.mockResolvedValue(null);
        mockPrisma.threads.count.mockResolvedValue(0);
        const newRow = makeThreadRow({ sessionId: `BAILEYS:WHATSAPP:${JID}` });
        mockPrisma.$queryRawUnsafe.mockResolvedValue([newRow]);
        mockPrisma.threads.upsert.mockResolvedValue({});

        await svc.ensureWhatsappThreadForContact(JID);

        const upsertArg = mockPrisma.threads.upsert.mock.calls[0][0];
        expect(upsertArg.where.session_id).toBe(`BAILEYS:WHATSAPP:${JID}`);
        expect(upsertArg.create).toMatchObject({
          thread_status: 'OPEN',
          attention_mode: 'HUMAN',
          object_type: 'WHATSAPP',
          metadata: expect.objectContaining({ openedFromAgenda: true }),
        });
      });

      it('registra evento THREAD_CREATED y notifica por websocket al crear', async () => {
        mockPrisma.meta_inbox_contacts.findUnique.mockResolvedValue({
          actor_external_id: JID,
        });
        mockPrisma.threads.findFirst.mockResolvedValue(null);
        mockPrisma.threads.count.mockResolvedValue(0);
        const newRow = makeThreadRow({ sessionId: `BAILEYS:WHATSAPP:${JID}` });
        mockPrisma.$queryRawUnsafe.mockResolvedValue([newRow]);
        mockPrisma.threads.upsert.mockResolvedValue({});

        await svc.ensureWhatsappThreadForContact(JID);

        expect(mockThreadEvent.recordThreadEvent).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'THREAD_CREATED',
            eventSource: 'HUMAN',
          }),
          mockPrisma,
        );
        expect(
          mockWebsocket.notificarMetaInboxThreadUpsert,
        ).toHaveBeenCalledTimes(1);
      });

      it('si falla THREAD_CREATED dentro de la transaccion no ejecuta notify post-commit', async () => {
        mockPrisma.meta_inbox_contacts.findUnique.mockResolvedValue({
          actor_external_id: JID,
        });
        mockPrisma.threads.findFirst.mockResolvedValue(null);
        mockPrisma.threads.count.mockResolvedValue(0);
        const newRow = makeThreadRow({ sessionId: `BAILEYS:WHATSAPP:${JID}` });
        mockPrisma.$queryRawUnsafe.mockResolvedValue([newRow]);
        mockPrisma.threads.upsert.mockResolvedValue({});
        mockThreadEvent.recordThreadEvent.mockRejectedValueOnce(
          new Error('thread_created_failed'),
        );

        await expect(svc.ensureWhatsappThreadForContact(JID)).rejects.toThrow(
          'thread_created_failed',
        );

        expect(mockCache.del).not.toHaveBeenCalled();
        expect(
          mockWebsocket.notificarMetaInboxThreadUpsert,
        ).not.toHaveBeenCalled();
      });

      it('lanza InternalServerErrorException si getThreadRow devuelve null tras upsert', async () => {
        mockPrisma.meta_inbox_contacts.findUnique.mockResolvedValue({
          actor_external_id: JID,
        });
        mockPrisma.threads.findFirst.mockResolvedValue(null);
        mockPrisma.threads.count.mockResolvedValue(0);
        mockPrisma.$queryRawUnsafe.mockResolvedValue([]); // getThreadRow retorna null
        mockPrisma.threads.upsert.mockResolvedValue({});

        await expect(
          svc.ensureWhatsappThreadForContact(JID),
        ).rejects.toBeInstanceOf(InternalServerErrorException);
      });
    });
  });

  // ──────────────────────────────────────────────
  // getStageTemplatePaths()
  // ──────────────────────────────────────────────

  describe('getStageTemplatePaths()', () => {
    it('lanza BadRequestException cuando stageActual está vacío', async () => {
      await expect(svc.getStageTemplatePaths('')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('lanza BadRequestException cuando stageActual solo tiene espacios', async () => {
      await expect(svc.getStageTemplatePaths('   ')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('devuelve stage_actual y array de caminos', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([
        {
          stageActual: 'inicio',
          posicion: 1,
          posiblesMatch: 'hola|hi',
          esFallback: false,
          procesaDatos: false,
          datoEsperado: null,
          modoDefault: null,
          factible: true,
          decision: 'continuar',
          accion: null,
          nuevoStage: 'menu',
          tipoRespuesta: 'texto',
          stageRoute: null,
        },
      ]);

      const result = await svc.getStageTemplatePaths('inicio');

      expect(result.stage_actual).toBe('inicio');
      expect(result.caminos).toHaveLength(1);
    });

    it('omite campos null, undefined y cadena vacía en los caminos', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([
        {
          stageActual: 'inicio',
          posicion: null,
          posiblesMatch: 'hola',
          esFallback: false,
          procesaDatos: false,
          datoEsperado: null,
          modoDefault: '',
          factible: null,
          decision: null,
          accion: null,
          nuevoStage: 'menu',
          tipoRespuesta: 'texto',
          stageRoute: null,
        },
      ]);

      const result = await svc.getStageTemplatePaths('inicio');
      const camino = result.caminos[0] as Record<string, unknown>;

      expect(camino).not.toHaveProperty('posicion');
      expect(camino).not.toHaveProperty('dato_esperado');
      expect(camino).not.toHaveProperty('modo_default');
      expect(camino).not.toHaveProperty('decision');
      expect(camino).toHaveProperty('posibles_match', 'hola');
      expect(camino).toHaveProperty('nuevo_stage', 'menu');
    });

    it('devuelve array vacío de caminos cuando no hay templates para el stage', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      const result = await svc.getStageTemplatePaths('stage-inexistente');
      expect(result.caminos).toHaveLength(0);
    });

    it('normaliza stageActual con trim', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await svc.getStageTemplatePaths('  inicio  ');
      const params = mockPrisma.$queryRawUnsafe.mock.calls[0];
      expect(params[1]).toBe('inicio');
    });
  });

  // ──────────────────────────────────────────────
  // updateThreadControl()
  // ──────────────────────────────────────────────

  describe('updateThreadControl()', () => {
    const before = makeSnapshot({
      threadStatus: 'OPEN',
      attentionMode: 'BOT',
      threadStage: 'inicio',
    });
    const after = makeSnapshot({
      threadStatus: 'CLOSED',
      attentionMode: 'HUMAN',
      threadStage: 'fin',
    });

    it('lanza NotFoundException cuando el thread no existe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(
        svc.updateThreadControl('sess-ghost', {}),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('devuelve ok:true con el estado actualizado', async () => {
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([after]);

      const result = await svc.updateThreadControl('sess-001', {
        threadStatus: 'CLOSED',
      });

      expect(result.ok).toBe(true);
      expect(result.threadStatus).toBe('CLOSED');
    });

    it('registra THREAD_STATUS_CHANGED solo cuando el status cambia', async () => {
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([after]);

      await svc.updateThreadControl('sess-001', { threadStatus: 'CLOSED' });

      const calls = mockThreadEvent.recordThreadEvent.mock.calls.map(
        (c) => c[0].eventType,
      );
      expect(calls).toContain('THREAD_STATUS_CHANGED');
    });

    it('NO registra THREAD_STATUS_CHANGED cuando el status no cambia', async () => {
      const sameStatus = makeSnapshot({ threadStatus: 'OPEN' });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([sameStatus])
        .mockResolvedValueOnce([sameStatus]);

      await svc.updateThreadControl('sess-001', { threadStatus: 'OPEN' });

      const calls = mockThreadEvent.recordThreadEvent.mock.calls.map(
        (c) => c[0].eventType,
      );
      expect(calls).not.toContain('THREAD_STATUS_CHANGED');
    });

    it('registra ATTENTION_MODE_CHANGED solo cuando el modo cambia', async () => {
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([after])
        .mockResolvedValueOnce([
          makeThreadRow({ attentionMode: 'HUMAN', assignedUserId: null }),
        ]);

      await svc.updateThreadControl('sess-001', { attentionMode: 'HUMAN' });

      const calls = mockThreadEvent.recordThreadEvent.mock.calls.map(
        (c) => c[0].eventType,
      );
      expect(calls).toContain('ATTENTION_MODE_CHANGED');
    });

    it('registra THREAD_STAGE_CHANGED solo cuando el stage cambia', async () => {
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([after]);

      await svc.updateThreadControl('sess-001', { threadStage: 'fin' });

      const calls = mockThreadEvent.recordThreadEvent.mock.calls.map(
        (c) => c[0].eventType,
      );
      expect(calls).toContain('THREAD_STAGE_CHANGED');
    });

    it('NO registra ningún evento cuando ningún campo cambia', async () => {
      const snap = makeSnapshot({
        threadStatus: 'OPEN',
        attentionMode: 'BOT',
        threadStage: 'inicio',
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([snap])
        .mockResolvedValueOnce([snap]);

      await svc.updateThreadControl('sess-001', {
        threadStatus: 'OPEN',
        attentionMode: 'BOT',
        threadStage: 'inicio',
      });

      expect(mockThreadEvent.recordThreadEvent).not.toHaveBeenCalled();
    });

    it('llama notifyThreadUpsert cuando existe cambio efectivo', async () => {
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([after]);

      await svc.updateThreadControl('sess-001', { threadStatus: 'CLOSED' });

      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).toHaveBeenCalledTimes(1);
    });

    it('no invalida cache ni emite websocket cuando el patch es un no-op vacio', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValueOnce([before]);

      const result = await svc.updateThreadControl('sess-001', {});

      expect(result.ok).toBe(true);
      expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
      expect(mockCache.del).not.toHaveBeenCalled();
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });

    it('si falla threadEvent dentro de la transaccion no ejecuta efectos post-commit', async () => {
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([after]);
      mockThreadEvent.recordThreadEvent.mockRejectedValueOnce(
        new Error('event_insert_failed'),
      );

      await expect(
        svc.updateThreadControl('sess-001', { threadStatus: 'CLOSED' }),
      ).rejects.toThrow('event_insert_failed');

      expect(mockCache.del).not.toHaveBeenCalled();
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });

    it('usa eventSource "HUMAN" por defecto', async () => {
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([after])
        .mockResolvedValueOnce([
          makeThreadRow({ attentionMode: 'HUMAN', assignedUserId: null }),
        ]);

      await svc.updateThreadControl('sess-001', { attentionMode: 'HUMAN' });

      const eventCall = mockThreadEvent.recordThreadEvent.mock.calls[0]?.[0];
      if (eventCall) expect(eventCall.eventSource).toBe('HUMAN');
    });

    it('autoasigna cuando entra a HUMAN y existe un solo usuario disponible', async () => {
      const beforeBot = makeSnapshot({
        attentionMode: 'N8N',
        assignedUserId: null,
      });
      const afterHuman = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: null,
      });
      const queueRow = makeThreadRow({
        attentionMode: 'HUMAN',
        assignedUserId: null,
      });
      const assignedRow = makeThreadRow({
        attentionMode: 'HUMAN',
        assignedUserId: 21,
        assignedUsername: 'agente.21',
        assignedDisplayName: 'Agente Uno',
        assignmentSource: 'auto_single',
      });

      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        { id: 21, username: 'agente.21', nombre: 'Agente', apellido: 'Uno' },
      ]);
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([beforeBot])
        .mockResolvedValueOnce([afterHuman])
        .mockResolvedValueOnce([queueRow])
        .mockResolvedValueOnce([{ userId: 21 }])
        .mockResolvedValueOnce([queueRow])
        .mockResolvedValueOnce([{ threadId: 'thread-uuid-1' }])
        .mockResolvedValueOnce([assignedRow]);

      const result = await svc.updateThreadControl('sess-001', {
        attentionMode: 'HUMAN',
      });

      expect(result.attentionMode).toBe('HUMAN');
      expect(mockThreadEvent.recordThreadEvent).toHaveBeenLastCalledWith(
        expect.objectContaining({
          eventType: 'THREAD_ASSIGNED',
          eventSource: 'SYSTEM',
        }),
        mockPrisma,
      );
    });
  });

  // ──────────────────────────────────────────────
  // archiveThread()
  // ──────────────────────────────────────────────

  describe('archiveThread()', () => {
    it('lanza NotFoundException cuando el thread no existe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(svc.archiveThread('sess-ghost')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('lanza BadRequestException si el thread está CLOSED', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([
        makeThreadRow({ threadStatus: 'CLOSED' }),
      ]);
      await expect(svc.archiveThread('sess-001')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('es no-op (devuelve tal cual) si ya está ARCHIVED', async () => {
      const archived = makeThreadRow({ threadStatus: 'ARCHIVED' });
      mockPrisma.$queryRawUnsafe.mockResolvedValue([archived]);
      const result = await svc.archiveThread('sess-001');
      expect(result.threadStatus).toBe('ARCHIVED');
      expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
      expect(mockCache.del).not.toHaveBeenCalled();
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });

    it('archiva un OPEN: limpia asignación y registra THREAD_STATUS_CHANGED', async () => {
      const open = makeThreadRow({
        threadStatus: 'OPEN',
        assignedUserId: 5,
      });
      const archived = makeThreadRow({
        threadStatus: 'ARCHIVED',
        assignedUserId: null,
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([open])
        .mockResolvedValueOnce([archived]);

      const result = await svc.archiveThread('sess-001');

      expect(result.threadStatus).toBe('ARCHIVED');
      expect(result.assignedUserId).toBeNull();
      expect(mockPrisma.$executeRawUnsafe).toHaveBeenCalledTimes(1);
      expect(mockThreadEvent.recordThreadEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'THREAD_STATUS_CHANGED',
          fromValue: 'OPEN',
          toValue: 'ARCHIVED',
        }),
        mockPrisma,
      );
    });

    it('si falla threadEvent al archivar no ejecuta notify post-commit', async () => {
      const open = makeThreadRow({
        threadStatus: 'OPEN',
        assignedUserId: 5,
      });
      const archived = makeThreadRow({
        threadStatus: 'ARCHIVED',
        assignedUserId: null,
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([open])
        .mockResolvedValueOnce([archived]);
      mockThreadEvent.recordThreadEvent.mockRejectedValueOnce(
        new Error('archive_event_failed'),
      );

      await expect(svc.archiveThread('sess-001')).rejects.toThrow(
        'archive_event_failed',
      );

      expect(mockCache.del).not.toHaveBeenCalled();
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });
  });

  // ──────────────────────────────────────────────
  // closeThread()
  // ──────────────────────────────────────────────

  describe('closeThread()', () => {
    it('lanza NotFoundException cuando el thread no existe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(svc.closeThread('sess-ghost')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('es no-op si ya está CLOSED', async () => {
      const closed = makeSnapshot({ threadStatus: 'CLOSED' });
      mockPrisma.$queryRawUnsafe.mockResolvedValue([closed]);
      const result = await svc.closeThread('sess-001');
      expect(result.threadStatus).toBe('CLOSED');
      expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
    });

    it('cierra un OPEN vía updateThreadControl', async () => {
      const open = makeSnapshot({ threadStatus: 'OPEN' });
      const closed = makeSnapshot({ threadStatus: 'CLOSED' });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([open])
        .mockResolvedValueOnce([open])
        .mockResolvedValueOnce([closed])
        .mockResolvedValueOnce([closed]);

      const result = await svc.closeThread('sess-001');

      expect(result.threadStatus).toBe('CLOSED');
      expect(mockThreadEvent.recordThreadEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'THREAD_STATUS_CHANGED',
          toValue: 'CLOSED',
        }),
        mockPrisma,
      );
    });
  });

  // ──────────────────────────────────────────────
  // transferToHuman()
  // ──────────────────────────────────────────────

  describe('transferToHuman()', () => {
    it('lanza NotFoundException cuando el thread no existe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(svc.transferToHuman('sess-ghost')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('lanza BadRequestException si el thread está CLOSED', async () => {
      const closed = makeSnapshot({ threadStatus: 'CLOSED' });
      mockPrisma.$queryRawUnsafe.mockResolvedValue([closed]);
      await expect(svc.transferToHuman('sess-001')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('pasa attentionMode a HUMAN sin tocar thread_status', async () => {
      const open = makeSnapshot({ threadStatus: 'OPEN', attentionMode: 'BOT' });
      const humano = makeSnapshot({
        threadStatus: 'OPEN',
        attentionMode: 'HUMAN',
      });
      // listarUsuariosDisponibles ya resuelve [] por defecto (beforeEach) → maybeAutoAssignThread
      // corta temprano sin candidatos; cualquier query intermedia recibe humano como fallback.
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([open])
        .mockResolvedValue([humano]);

      const result = await svc.transferToHuman('sess-001');

      expect(result.attentionMode).toBe('HUMAN');
      expect(result.threadStatus).toBe('OPEN');
    });

    it('bloquea transferToHuman cuando el thread FCA quedo seller_only', async () => {
      const open = makeSnapshot({
        threadStatus: 'OPEN',
        attentionMode: 'BOT',
        objectType: 'FACEBOOK',
        sourceChannel: 'fca_marketplace',
      });
      const fcaSellerOnly = makeThreadRow({
        sessionId: 'sess-001',
        objectType: 'FACEBOOK',
        sourceChannel: 'fca_marketplace',
        threadStatus: 'OPEN',
        attentionMode: 'BOT',
        metadata: {
          fca: {
            remoteParticipantReachable: false,
            channelCapability: 'SELLER_ONLY',
          },
        },
      });

      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([open])
        .mockResolvedValueOnce([open])
        .mockResolvedValueOnce([fcaSellerOnly]);

      await expect(svc.transferToHuman('sess-001')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
      expect(mockThreadEvent.recordThreadEvent).not.toHaveBeenCalled();
    });
  });

  // ──────────────────────────────────────────────
  // changeThreadStage()
  // ──────────────────────────────────────────────

  describe('changeThreadStage()', () => {
    it('lanza NotFoundException cuando el thread no existe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(
        svc.changeThreadStage('sess-ghost', 'inicio'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lanza BadRequestException si el thread está CLOSED', async () => {
      const closed = makeSnapshot({ threadStatus: 'CLOSED' });
      mockPrisma.$queryRawUnsafe.mockResolvedValue([closed]);
      await expect(
        svc.changeThreadStage('sess-001', 'fin'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('cambia el stage vía updateThreadControl', async () => {
      const before = makeSnapshot({ threadStage: 'inicio' });
      const after = makeSnapshot({ threadStage: 'intencion_ofertas' });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([after])
        .mockResolvedValueOnce([after]);

      const result = await svc.changeThreadStage(
        'sess-001',
        'intencion_ofertas',
      );

      expect(result.threadStage).toBe('intencion_ofertas');
    });
  });

  // ──────────────────────────────────────────────
  // patchStageControl()
  // ──────────────────────────────────────────────

  describe('patchStageControl()', () => {
    it('lanza NotFoundException cuando el thread no existe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(
        svc.patchStageControl('sess-ghost', { foo: 'bar' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('mergea el patch vía updateThreadControl sin tocar status/attentionMode', async () => {
      const before = makeSnapshot({ stageControl: { a: 1 } });
      const after = makeSnapshot({ stageControl: { a: 1, b: 2 } });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([after])
        .mockResolvedValueOnce([after]);

      const result = await svc.patchStageControl('sess-001', { b: 2 });

      expect(result.stageControl).toEqual({ a: 1, b: 2 });
    });
  });

  // ──────────────────────────────────────────────
  // reopenThread()
  // ──────────────────────────────────────────────

  describe('reopenThread()', () => {
    it('lanza NotFoundException cuando el thread no existe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(svc.reopenThread('sess-ghost')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('es no-op si el thread ya esta OPEN en modo HUMAN', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([
        makeThreadRow({ threadStatus: 'OPEN' }),
      ]);
      const result = await svc.reopenThread('sess-001');
      expect(result.threadStatus).toBe('OPEN');
      expect(result.attentionMode).toBe('HUMAN');
      expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
      expect(mockThreadEvent.recordThreadEvent).not.toHaveBeenCalled();
      expect(mockCache.del).not.toHaveBeenCalled();
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });

    it('lanza BadRequestException cuando el thread no está ARCHIVED y tampoco ya quedó OPEN/HUMAN', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([
        makeThreadRow({ threadStatus: 'OPEN', attentionMode: 'BOT' }),
      ]);
      await expect(svc.reopenThread('sess-001')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('lanza BadRequestException también cuando el thread está CLOSED', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([
        makeThreadRow({ threadStatus: 'CLOSED' }),
      ]);
      await expect(svc.reopenThread('sess-001')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('reabre thread ARCHIVED: ejecuta UPDATE y devuelve ThreadRow', async () => {
      const archived = makeThreadRow({ threadStatus: 'ARCHIVED' });
      const reopened = makeThreadRow({
        threadStatus: 'OPEN',
        attentionMode: 'HUMAN',
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([archived])
        .mockResolvedValueOnce([reopened])
        .mockResolvedValueOnce([reopened]);

      const result = await svc.reopenThread('sess-001');

      expect(mockPrisma.$executeRawUnsafe).toHaveBeenCalledTimes(1);
      expect(result.threadStatus).toBe('OPEN');
      expect(result.attentionMode).toBe('HUMAN');
    });

    it('bloquea reopenThread para FCA seller_only sin tocar estado', async () => {
      const archivedSellerOnly = makeThreadRow({
        sessionId: 'sess-001',
        objectType: 'FACEBOOK',
        sourceChannel: 'fca_marketplace',
        threadStatus: 'ARCHIVED',
        attentionMode: 'BOT',
        metadata: {
          fca: {
            remoteParticipantReachable: false,
            channelCapability: 'SELLER_ONLY',
          },
        },
      });
      mockPrisma.$queryRawUnsafe.mockResolvedValueOnce([archivedSellerOnly]);

      await expect(svc.reopenThread('sess-001')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
      expect(mockThreadEvent.recordThreadEvent).not.toHaveBeenCalled();
    });

    it('bloquea reopenThread para Fanpage archivado', async () => {
      const archivedFanpage = makeThreadRow({
        sessionId: 'sess-001',
        objectType: 'FACEBOOK',
        sourceChannel: 'meta_page',
        threadStatus: 'ARCHIVED',
      });
      mockPrisma.$queryRawUnsafe.mockResolvedValueOnce([archivedFanpage]);

      await expect(svc.reopenThread('sess-001')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
      expect(mockThreadEvent.recordThreadEvent).not.toHaveBeenCalled();
    });

    it('bloquea reopenThread para Instagram archivado', async () => {
      const archivedInstagram = makeThreadRow({
        sessionId: 'sess-001',
        objectType: 'INSTAGRAM',
        sourceChannel: 'instagram_dm',
        threadStatus: 'ARCHIVED',
      });
      mockPrisma.$queryRawUnsafe.mockResolvedValueOnce([archivedInstagram]);

      await expect(svc.reopenThread('sess-001')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
      expect(mockThreadEvent.recordThreadEvent).not.toHaveBeenCalled();
    });

    it('registra evento THREAD_REOPENED con fromValue=ARCHIVED', async () => {
      const archived = makeThreadRow({ threadStatus: 'ARCHIVED' });
      const reopened = makeThreadRow({ threadStatus: 'OPEN' });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([archived])
        .mockResolvedValueOnce([reopened])
        .mockResolvedValueOnce([reopened]);

      await svc.reopenThread('sess-001');

      expect(mockThreadEvent.recordThreadEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'THREAD_REOPENED',
          fromValue: 'ARCHIVED',
          toValue: 'OPEN',
          eventSource: 'HUMAN',
        }),
        mockPrisma,
      );
    });

    it('si falla threadEvent al reabrir no ejecuta notify post-commit', async () => {
      const archived = makeThreadRow({ threadStatus: 'ARCHIVED' });
      const reopened = makeThreadRow({ threadStatus: 'OPEN' });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([archived])
        .mockResolvedValueOnce([reopened]);
      mockThreadEvent.recordThreadEvent.mockRejectedValueOnce(
        new Error('reopen_event_failed'),
      );

      await expect(svc.reopenThread('sess-001')).rejects.toThrow(
        'reopen_event_failed',
      );

      expect(mockCache.del).not.toHaveBeenCalled();
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });

    it('lanza InternalServerErrorException si getThreadRow falla tras UPDATE', async () => {
      const archived = makeThreadRow({ threadStatus: 'ARCHIVED' });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([archived])
        .mockResolvedValueOnce([]); // getThreadRow retorna null después del UPDATE

      await expect(svc.reopenThread('sess-001')).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
    });

    it('autoasigna al reabrir cuando existe un usuario disponible', async () => {
      const archived = makeThreadRow({ threadStatus: 'ARCHIVED' });
      const reopened = makeThreadRow({
        threadStatus: 'OPEN',
        attentionMode: 'HUMAN',
        assignedUserId: null,
      });
      const assigned = makeThreadRow({
        threadStatus: 'OPEN',
        attentionMode: 'HUMAN',
        assignedUserId: 9,
        assignedUsername: 'agent.9',
        assignedDisplayName: 'Agent Nine',
        assignmentSource: 'auto_single',
      });
      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        { id: 9, username: 'agent.9', nombre: 'Agent', apellido: 'Nine' },
      ]);
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([archived])
        .mockResolvedValueOnce([reopened])
        .mockResolvedValueOnce([reopened])
        .mockResolvedValueOnce([{ userId: 9 }])
        .mockResolvedValueOnce([{ threadId: 'thread-uuid-1' }])
        .mockResolvedValueOnce([assigned]);

      const result = await svc.reopenThread('sess-001');

      expect(result.assignedUserId).toBe(9);
    });

    it('prioriza sticky assignment al reabrir si el ultimo agente sigue elegible', async () => {
      mockCache.get.mockImplementation(async (key: string) => {
        if (key === 'thread:assignment-settings') {
          return {
            id: 1,
            mode: 'round_robin',
            assignmentScope: 'by_phone_access',
            allowReassignment: true,
            autoAssignOnHuman: true,
            stickyAssignment: true,
            timezone: 'America/Santiago',
            maxOpenThreadsPerUser: null,
            updatedAt: new Date().toISOString(),
            schedule: [],
          };
        }
        return undefined;
      });

      const archived = makeThreadRow({
        threadStatus: 'ARCHIVED',
        lastAssignedUserId: 10,
      });
      const reopened = makeThreadRow({
        threadStatus: 'OPEN',
        attentionMode: 'HUMAN',
        assignedUserId: null,
        lastAssignedUserId: 10,
      });
      const assigned = makeThreadRow({
        threadStatus: 'OPEN',
        attentionMode: 'HUMAN',
        assignedUserId: 10,
        assignedUsername: 'agent.10',
        assignedDisplayName: 'Agent Ten',
        assignmentSource: 'auto_sticky',
        lastAssignedUserId: 10,
      });

      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        { id: 10, username: 'agent.10', nombre: 'Agent', apellido: 'Ten' },
        { id: 20, username: 'agent.20', nombre: 'Agent', apellido: 'Twenty' },
      ]);
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([archived])
        .mockResolvedValueOnce([reopened])
        .mockResolvedValueOnce([reopened])
        .mockResolvedValueOnce([{ userId: 10 }, { userId: 20 }])
        .mockResolvedValueOnce([{ threadId: 'thread-uuid-1' }])
        .mockResolvedValueOnce([assigned]);

      const result = await svc.reopenThread('sess-001');

      expect(result.assignedUserId).toBe(10);
      expect(result.assignmentSource).toBe('auto_sticky');
      expect(mockPrisma.$executeRawUnsafe).not.toHaveBeenCalledWith(
        expect.stringContaining('thread_assignment_cursor'),
        expect.anything(),
        expect.anything(),
      );
    });
  });

  // ──────────────────────────────────────────────
  // claimThread()
  // ──────────────────────────────────────────────

  describe('claimThread()', () => {
    const agent = {
      id: 12,
      username: 'agent.12',
      rol: 'agente',
      permisos: [],
    };

    it('asigna thread HUMAN OPEN y devuelve el thread actualizado', async () => {
      const before = makeThreadRow({
        assignedUserId: null,
        metadata: { wa: { recipientPhone: '56911111111' } },
      });
      const after = makeThreadRow({
        assignedUserId: 12,
        assignedAt: new Date('2024-01-15T10:01:00Z'),
        assignmentSource: 'claim',
        queueEnteredAt: new Date('2024-01-15T10:00:00Z'),
        metadata: { wa: { recipientPhone: '56911111111' } },
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([{ ok: true }])
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([{ ok: true }])
        .mockResolvedValueOnce([{ threadId: 'thread-uuid-1' }])
        .mockResolvedValueOnce([after]);

      const result = await svc.claimThread('sess-001', agent);

      expect(result.assignedUserId).toBe(12);
      expect(mockThreadEvent.recordThreadEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'THREAD_ASSIGNED',
          toValue: '12',
        }),
        mockPrisma,
      );
      expect(mockWebsocket.notificarMetaInboxThreadUpsert).toHaveBeenCalled();
    });

    it('lanza BadRequestException cuando el thread no está en HUMAN', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([
        makeThreadRow({ attentionMode: 'N8N' }),
      ]);

      await expect(svc.claimThread('sess-001', agent)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('lanza ConflictException cuando otro usuario ya lo tomó', async () => {
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([makeThreadRow()])
        .mockResolvedValueOnce([{ ok: true }])
        .mockResolvedValueOnce([
          {
            threadStatus: 'OPEN',
            attentionMode: 'HUMAN',
            assignedUserId: 99,
            metadata: { wa: { recipientPhone: '56911111111' } },
          },
        ]);

      await expect(svc.claimThread('sess-001', agent)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('trata un retry del mismo claimant como noop idempotente', async () => {
      const alreadyClaimed = makeThreadRow({
        assignedUserId: 12,
        assignedAt: new Date('2024-01-15T10:01:00Z'),
        assignmentSource: 'claim',
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([alreadyClaimed])
        .mockResolvedValueOnce([{ ok: true }])
        .mockResolvedValueOnce([
          {
            threadStatus: 'OPEN',
            attentionMode: 'HUMAN',
            assignedUserId: 12,
            metadata: { wa: { recipientPhone: '56911111111' } },
          },
        ])
        .mockResolvedValueOnce([alreadyClaimed]);

      const result = await svc.claimThread('sess-001', agent);

      expect(result.assignedUserId).toBe(12);
      expect(mockThreadEvent.recordThreadEvent).not.toHaveBeenCalled();
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });
  });

  describe('listAssignmentCandidates()', () => {
    const admin = {
      id: 1,
      username: 'admin.1',
      rol: 'admin',
      permisos: ['supervision_threads'],
    };

    it('lista solo candidatos elegibles para WhatsApp segun user_phone_access', async () => {
      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        { id: 10, username: 'agent.10', nombre: 'Agent', apellido: 'Ten' },
        { id: 20, username: 'agent.20', nombre: 'Agent', apellido: 'Twenty' },
      ]);
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([makeThreadRow()])
        .mockResolvedValueOnce([{ userId: 20 }]);

      const result = await svc.listAssignmentCandidates('sess-001', admin);

      expect(result).toEqual([
        {
          id: 20,
          username: 'agent.20',
          displayName: 'Agent Twenty',
        },
      ]);
    });

    it('rechaza listar candidatos si el usuario no puede gestionar asignaciones', async () => {
      await expect(
        svc.listAssignmentCandidates('sess-001', {
          id: 7,
          username: 'agent.7',
          rol: 'agente',
          permisos: [],
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('releaseThread()', () => {
    const agent = {
      id: 12,
      username: 'agent.12',
      rol: 'agente',
      permisos: [],
    };

    it('libera un thread asignado por su dueño y lo devuelve a cola', async () => {
      const before = makeThreadRow({
        assignedUserId: 12,
        assignedUsername: 'agent.12',
        assignedDisplayName: 'Agent Twelve',
        assignmentSource: 'claim',
      });
      const after = makeThreadRow({
        assignedUserId: null,
        assignedUsername: null,
        assignedDisplayName: null,
        assignedAt: null,
        assignmentSource: null,
        queueEnteredAt: new Date('2024-01-15T10:05:00Z'),
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([{ threadId: 'thread-uuid-1' }])
        .mockResolvedValueOnce([after]);

      const result = await svc.releaseThread('sess-001', agent);

      expect(result.assignedUserId).toBeNull();
      expect(mockThreadEvent.recordThreadEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'THREAD_UNASSIGNED',
          fromValue: '12',
        }),
        mockPrisma,
      );
    });

    it('lanza ForbiddenException si un agente intenta liberar un thread de otro usuario', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([
        makeThreadRow({ assignedUserId: 99 }),
      ]);

      await expect(svc.releaseThread('sess-001', agent)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('assignThread()', () => {
    const admin = {
      id: 1,
      username: 'admin.1',
      rol: 'admin',
      permisos: ['supervision_threads'],
    };

    it('reasigna manualmente un thread HUMAN a otro usuario', async () => {
      const before = makeThreadRow({
        assignedUserId: 12,
        assignedUsername: 'agent.12',
        assignedDisplayName: 'Agent Twelve',
        metadata: { wa: { recipientPhone: '56911111111' } },
      });
      const after = makeThreadRow({
        assignedUserId: 30,
        assignedUsername: 'agent.30',
        assignedDisplayName: 'Agent Thirty',
        assignmentSource: 'manual',
        metadata: { wa: { recipientPhone: '56911111111' } },
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([
          {
            id: 30,
            username: 'agent.30',
            nombre: 'Agent',
            apellido: 'Thirty',
          },
        ])
        .mockResolvedValueOnce([{ ok: true }])
        .mockResolvedValueOnce([before])
        .mockResolvedValueOnce([
          {
            id: 30,
            username: 'agent.30',
            nombre: 'Agent',
            apellido: 'Thirty',
          },
        ])
        .mockResolvedValueOnce([{ ok: true }])
        .mockResolvedValueOnce([{ threadId: 'thread-uuid-1' }])
        .mockResolvedValueOnce([after]);

      const result = await svc.assignThread('sess-001', 30, admin);

      expect(result.assignedUserId).toBe(30);
      expect(mockThreadEvent.recordThreadEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'THREAD_ASSIGNED',
          toValue: '30',
        }),
        mockPrisma,
      );
    });

    it('trata reasignar al mismo assignee como noop idempotente', async () => {
      const alreadyAssigned = makeThreadRow({
        assignedUserId: 30,
        assignedUsername: 'agent.30',
        assignedDisplayName: 'Agent Thirty',
        assignedAt: new Date('2024-01-15T10:01:00Z'),
        assignmentSource: 'manual',
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([alreadyAssigned])
        .mockResolvedValueOnce([
          {
            id: 30,
            username: 'agent.30',
            nombre: 'Agent',
            apellido: 'Thirty',
          },
        ])
        .mockResolvedValueOnce([{ ok: true }])
        .mockResolvedValueOnce([
          {
            threadStatus: 'OPEN',
            attentionMode: 'HUMAN',
            assignedUserId: 30,
            metadata: { wa: { recipientPhone: '56911111111' } },
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 30,
            username: 'agent.30',
            nombre: 'Agent',
            apellido: 'Thirty',
          },
        ])
        .mockResolvedValueOnce([alreadyAssigned]);

      const result = await svc.assignThread('sess-001', 30, admin);

      expect(result.assignedUserId).toBe(30);
      expect(mockThreadEvent.recordThreadEvent).not.toHaveBeenCalled();
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });

    it('lanza ForbiddenException si un agente sin privilegios intenta reasignar', async () => {
      const agent = {
        id: 12,
        username: 'agent.12',
        rol: 'agente',
        permisos: [],
      };

      await expect(
        svc.assignThread('sess-001', 30, agent),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('auto assignment helpers', () => {
    it('deja el thread en cola si WhatsApp no tiene candidatos elegibles', async () => {
      const beforeBot = makeSnapshot({
        attentionMode: 'N8N',
        assignedUserId: null,
      });
      const afterHuman = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: null,
      });
      const queueRow = makeThreadRow({
        attentionMode: 'HUMAN',
        assignedUserId: null,
        metadata: { wa: { recipientPhone: '56911111111' } },
      });

      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        { id: 10, username: 'agent.10', nombre: 'Agent', apellido: 'Ten' },
      ]);
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([beforeBot])
        .mockResolvedValueOnce([afterHuman])
        .mockResolvedValueOnce([queueRow])
        .mockResolvedValueOnce([]);

      await svc.updateThreadControl('sess-001', { attentionMode: 'HUMAN' });

      const calls = mockThreadEvent.recordThreadEvent.mock.calls.map(
        (c) => c[0].eventType,
      );
      expect(calls).toContain('ATTENTION_MODE_CHANGED');
      expect(calls).not.toContain('THREAD_ASSIGNED');
    });

    it('autoasigna non-whatsapp a un solo candidato disponible', async () => {
      const beforeBot = makeSnapshot({
        objectType: 'PAGE',
        sourceChannel: 'meta_page',
        attentionMode: 'N8N',
        assignedUserId: null,
      });
      const afterHuman = makeSnapshot({
        objectType: 'PAGE',
        sourceChannel: 'meta_page',
        attentionMode: 'HUMAN',
        assignedUserId: null,
      });
      const queueRow = makeThreadRow({
        objectType: 'PAGE',
        sourceChannel: 'meta_page',
        attentionMode: 'HUMAN',
        assignedUserId: null,
        metadata: null,
      });
      const assigned = makeThreadRow({
        objectType: 'PAGE',
        sourceChannel: 'meta_page',
        attentionMode: 'HUMAN',
        assignedUserId: 21,
        assignedUsername: 'agent.21',
        assignedDisplayName: 'Agent Twenty One',
        assignmentSource: 'auto_single',
        metadata: null,
      });

      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        {
          id: 21,
          username: 'agent.21',
          nombre: 'Agent',
          apellido: 'Twenty One',
        },
      ]);
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([beforeBot])
        .mockResolvedValueOnce([afterHuman])
        .mockResolvedValueOnce([queueRow])
        .mockResolvedValueOnce([queueRow])
        .mockResolvedValueOnce([{ threadId: 'thread-uuid-1' }])
        .mockResolvedValueOnce([assigned]);

      await svc.updateThreadControl('sess-001', { attentionMode: 'HUMAN' });

      expect(mockThreadEvent.recordThreadEvent).toHaveBeenLastCalledWith(
        expect.objectContaining({
          eventType: 'THREAD_ASSIGNED',
          eventSource: 'SYSTEM',
          toValue: '21',
        }),
        mockPrisma,
      );
    });

    it('usa round robin general para non-whatsapp cuando hay mas de un candidato', async () => {
      const beforeBot = makeSnapshot({
        objectType: 'PAGE',
        sourceChannel: 'meta_page',
        attentionMode: 'N8N',
        assignedUserId: null,
      });
      const afterHuman = makeSnapshot({
        objectType: 'PAGE',
        sourceChannel: 'meta_page',
        attentionMode: 'HUMAN',
        assignedUserId: null,
      });
      const queueRow = makeThreadRow({
        objectType: 'PAGE',
        sourceChannel: 'meta_page',
        attentionMode: 'HUMAN',
        assignedUserId: null,
        metadata: null,
      });
      const assigned = makeThreadRow({
        objectType: 'PAGE',
        sourceChannel: 'meta_page',
        attentionMode: 'HUMAN',
        assignedUserId: 20,
        assignedUsername: 'agent.20',
        assignedDisplayName: 'Agent Twenty',
        assignmentSource: 'auto_round_robin',
        metadata: null,
      });

      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        { id: 10, username: 'agent.10', nombre: 'Agent', apellido: 'Ten' },
        { id: 20, username: 'agent.20', nombre: 'Agent', apellido: 'Twenty' },
      ]);
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([beforeBot])
        .mockResolvedValueOnce([afterHuman])
        .mockResolvedValueOnce([queueRow])
        .mockResolvedValueOnce([queueRow])
        .mockResolvedValueOnce([{ lastUserId: 10 }])
        .mockResolvedValueOnce([{ threadId: 'thread-uuid-1' }])
        .mockResolvedValueOnce([assigned]);

      await svc.updateThreadControl('sess-001', { attentionMode: 'HUMAN' });

      expect(mockPrisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('thread_assignment_cursor'),
        'non_whatsapp',
        20,
      );
    });

    it('elige round robin cuando hay dos agentes disponibles en WhatsApp', async () => {
      const beforeBot = makeSnapshot({
        attentionMode: 'N8N',
        assignedUserId: null,
      });
      const afterHuman = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: null,
      });
      const baseRow = makeThreadRow({
        attentionMode: 'HUMAN',
        assignedUserId: null,
        metadata: { wa: { recipientPhone: '56911111111' } },
      });
      const assigned = makeThreadRow({
        attentionMode: 'HUMAN',
        assignedUserId: 20,
        assignedUsername: 'agent.20',
        assignedDisplayName: 'Agent Twenty',
        assignmentSource: 'auto_round_robin',
        metadata: { wa: { recipientPhone: '56911111111' } },
      });

      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        { id: 10, username: 'agent.10', nombre: 'Agent', apellido: 'Ten' },
        { id: 20, username: 'agent.20', nombre: 'Agent', apellido: 'Twenty' },
      ]);
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([beforeBot])
        .mockResolvedValueOnce([afterHuman])
        .mockResolvedValueOnce([baseRow])
        .mockResolvedValueOnce([{ userId: 10 }, { userId: 20 }])
        .mockResolvedValueOnce([baseRow])
        .mockResolvedValueOnce([{ lastUserId: 10 }])
        .mockResolvedValueOnce([{ threadId: 'thread-uuid-1' }])
        .mockResolvedValueOnce([assigned]);

      await svc.updateThreadControl('sess-001', { attentionMode: 'HUMAN' });

      expect(mockPrisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('thread_assignment_cursor'),
        'whatsapp:56911111111',
        20,
      );
    });

    it('no autoasigna fuera del horario configurado', async () => {
      mockCache.get.mockImplementation(async (key: string) => {
        if (key === 'thread:assignment-settings') {
          return {
            id: 1,
            mode: 'round_robin',
            assignmentScope: 'by_phone_access',
            allowReassignment: true,
            autoAssignOnHuman: true,
            stickyAssignment: false,
            timezone: 'America/Santiago',
            maxOpenThreadsPerUser: null,
            updatedAt: new Date().toISOString(),
            schedule: [
              {
                weekday: 1,
                startTime: '09:00',
                endTime: '10:00',
                isEnabled: true,
              },
            ],
          };
        }
        return undefined;
      });

      jest.useFakeTimers().setSystemTime(new Date('2026-06-09T16:00:00Z'));

      const beforeBot = makeSnapshot({
        attentionMode: 'N8N',
        assignedUserId: null,
      });
      const afterHuman = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: null,
      });
      const queueRow = makeThreadRow({
        attentionMode: 'HUMAN',
        assignedUserId: null,
        metadata: { wa: { recipientPhone: '56911111111' } },
      });

      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        { id: 10, username: 'agent.10', nombre: 'Agent', apellido: 'Ten' },
      ]);
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([beforeBot])
        .mockResolvedValueOnce([afterHuman])
        .mockResolvedValueOnce([queueRow]);

      await svc.updateThreadControl('sess-001', { attentionMode: 'HUMAN' });

      const calls = mockThreadEvent.recordThreadEvent.mock.calls.map(
        (c) => c[0].eventType,
      );
      expect(calls).toContain('ATTENTION_MODE_CHANGED');
      expect(calls).not.toContain('THREAD_ASSIGNED');
      jest.useRealTimers();
    });
  });

  // ──────────────────────────────────────────────
  // resolveSessionIdForAutomation()
  // ──────────────────────────────────────────────

  describe('resolveSessionIdForAutomation()', () => {
    it('devuelve sessionId directamente cuando se proporciona y existe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([{ sessionId: 'sess-001' }]);
      const result = await svc.resolveSessionIdForAutomation({
        sessionId: 'sess-001',
      });
      expect(result).toBe('sess-001');
    });

    it('lanza NotFoundException cuando el sessionId proporcionado no existe', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(
        svc.resolveSessionIdForAutomation({ sessionId: 'sess-ghost' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lanza BadRequestException cuando no hay sessionId ni actorExternalId+objectType', async () => {
      await expect(
        svc.resolveSessionIdForAutomation({}),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('lanza BadRequestException cuando solo hay actorExternalId sin objectType', async () => {
      await expect(
        svc.resolveSessionIdForAutomation({ actorExternalId: '56912345678' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('resuelve por actorExternalId+objectType cuando no hay sessionId', async () => {
      const row = makeThreadRow({ sessionId: 'sess-by-actor' });
      mockPrisma.$queryRawUnsafe.mockResolvedValue([row]);
      const result = await svc.resolveSessionIdForAutomation({
        actorExternalId: '56912345678@s.whatsapp.net',
        objectType: 'WHATSAPP',
      });
      expect(result).toBe('sess-by-actor');
    });

    it('lanza NotFoundException cuando no hay thread para actorExternalId+objectType', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(
        svc.resolveSessionIdForAutomation({
          actorExternalId: 'actor-ghost',
          objectType: 'WHATSAPP',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ──────────────────────────────────────────────
  // getThreadIdentity()
  // ──────────────────────────────────────────────

  describe('getThreadIdentity()', () => {
    it('devuelve identity desde threads cuando el thread existe', async () => {
      const identity = {
        sessionId: 'sess-001',
        actorExternalId: 'actor',
        objectType: 'WHATSAPP',
        sourceChannel: null,
      };
      mockPrisma.$queryRawUnsafe.mockResolvedValue([identity]);
      const result = await svc.getThreadIdentity('sess-001');
      expect(result).toEqual(identity);
      expect(mockPrisma.$queryRawUnsafe).toHaveBeenCalledTimes(1);
    });

    it('hace fallback a thread_messages cuando threads no tiene el session_id', async () => {
      const fallbackIdentity = {
        sessionId: 'sess-001',
        actorExternalId: 'actor',
        objectType: 'WHATSAPP',
        sourceChannel: null,
      };
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([]) // sin fila en threads
        .mockResolvedValueOnce([fallbackIdentity]); // fila en thread_messages

      const result = await svc.getThreadIdentity('sess-001');

      expect(result).toEqual(fallbackIdentity);
      expect(mockPrisma.$queryRawUnsafe).toHaveBeenCalledTimes(2);
    });

    it('devuelve null cuando no existe en threads ni en thread_messages', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      const result = await svc.getThreadIdentity('sess-ghost');
      expect(result).toBeNull();
    });
  });

  // ──────────────────────────────────────────────
  // notifyThreadUpsert()
  // ──────────────────────────────────────────────

  describe('notifyThreadUpsert()', () => {
    it('llama a websocketNotifier con los campos correctos del snapshot', async () => {
      const snapshot = makeSnapshot({
        threadId: 'thread-id-x',
        sessionId: 'sess-x',
        lastMessageAt: new Date('2024-06-01T12:00:00Z'),
      });

      await svc.notifyThreadUpsert(snapshot);

      expect(mockWebsocket.notificarMetaInboxThreadUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          threadId: 'thread-id-x',
          sessionId: 'sess-x',
          threadStatus: snapshot.threadStatus,
          attentionMode: snapshot.attentionMode,
        }),
      );
    });

    it('convierte lastMessageAt a ISO string antes de notificar', async () => {
      const snapshot = makeSnapshot({
        lastMessageAt: new Date('2024-06-01T12:00:00Z'),
      });
      await svc.notifyThreadUpsert(snapshot);
      const arg = mockWebsocket.notificarMetaInboxThreadUpsert.mock.calls[0][0];
      expect(arg.lastMessageAt).toBe('2024-06-01T12:00:00.000Z');
    });
  });

  // ──────────────────────────────────────────────
  // resolveThreadByActor()
  // ──────────────────────────────────────────────

  describe('resolveThreadByActor()', () => {
    it('devuelve ThreadRow cuando existe thread para el actor', async () => {
      const row = makeThreadRow();
      mockPrisma.$queryRawUnsafe.mockResolvedValue([row]);
      const result = await svc.resolveThreadByActor('actor', 'WHATSAPP');
      expect(result).toMatchObject(row);
      expect(result).toEqual(
        expect.objectContaining({
          queueBusinessAgeMs: expect.any(Number),
          queueAlertLevel: null,
          queueSlaRunning: false,
          queueSlaPaused: false,
        }),
      );
    });

    it('lanza NotFoundException cuando no hay thread para el actor', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
      await expect(
        svc.resolveThreadByActor('actor-ghost', 'WHATSAPP'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ──────────────────────────────────────────────
  // SLA de cola: programacion y cruce de umbrales
  // ──────────────────────────────────────────────

  describe('queue SLA scheduling', () => {
    const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

    const withSnapshotInCache = (
      snapshot: ThreadControlSnapshot,
      settingsOverrides: Record<string, unknown> = {},
    ) => {
      mockCache.get.mockImplementation(async (key: string) => {
        if (key === 'thread:assignment-settings') {
          return {
            id: 1,
            mode: 'round_robin',
            assignmentScope: 'by_phone_access',
            allowReassignment: true,
            autoAssignOnHuman: true,
            stickyAssignment: false,
            timezone: 'America/Santiago',
            maxOpenThreadsPerUser: null,
            queueWarningMinutes: 10,
            queueCriticalMinutes: 30,
            updatedAt: new Date().toISOString(),
            schedule: [],
            ...settingsOverrides,
          };
        }
        if (key === `thread:snapshot:${snapshot.sessionId}`) {
          return snapshot;
        }
        return undefined;
      });
    };

    it('notifyThreadUpsert programa jobs warning y critical para hilo en cola', async () => {
      const enteredAt = new Date();
      const snapshot = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: null,
        queueEnteredAt: enteredAt,
      });

      await svc.notifyThreadUpsert(snapshot);
      await flushAsync();

      expect(mockQueueSla.add).toHaveBeenCalledTimes(2);
      const calls = mockQueueSla.add.mock.calls;
      const warningCall = calls.find((c) => c[1].level === 'warning');
      const criticalCall = calls.find((c) => c[1].level === 'critical');
      expect(warningCall).toBeDefined();
      expect(criticalCall).toBeDefined();
      // jobId sin ":" (BullMQ lo rechaza salvo con exactamente 2) — ver
      // ThreadSlaSchedulerService.buildJobId.
      expect(warningCall![2].jobId).toBe(
        `queue-sla_${encodeURIComponent(snapshot.sessionId)}_warning_${enteredAt.getTime()}`,
      );
      // Sin horario configurado el cruce es tiempo corrido: ~10 y ~30 min.
      expect(warningCall![2].delay).toBeGreaterThan(9 * 60_000);
      expect(warningCall![2].delay).toBeLessThanOrEqual(10 * 60_000);
      expect(criticalCall![2].delay).toBeGreaterThan(29 * 60_000);
      expect(criticalCall![2].delay).toBeLessThanOrEqual(30 * 60_000);
    });

    it('notifyThreadUpsert no programa jobs para hilo asignado', async () => {
      const snapshot = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: 7,
        queueEnteredAt: new Date(),
      });

      await svc.notifyThreadUpsert(snapshot);
      await flushAsync();

      expect(mockQueueSla.add).not.toHaveBeenCalled();
    });

    it('handleQueueSlaCrossing notifica cuando el umbral ya se cruzo', async () => {
      const enteredAt = new Date(Date.now() - 11 * 60_000);
      const snapshot = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: null,
        queueEnteredAt: enteredAt,
      });
      withSnapshotInCache(snapshot);

      const result = await svc.handleQueueSlaCrossing({
        sessionId: snapshot.sessionId,
        level: 'warning',
        queueEnteredAtMs: enteredAt.getTime(),
      });

      expect(result).toBe('notified');
      expect(mockWebsocket.notificarMetaInboxThreadUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: snapshot.sessionId,
          queueAlertLevel: 'warning',
        }),
      );
    });

    it('handleQueueSlaCrossing omite hilos ya asignados', async () => {
      const enteredAt = new Date(Date.now() - 11 * 60_000);
      const snapshot = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: 9,
        queueEnteredAt: enteredAt,
      });
      withSnapshotInCache(snapshot);

      const result = await svc.handleQueueSlaCrossing({
        sessionId: snapshot.sessionId,
        level: 'warning',
        queueEnteredAtMs: enteredAt.getTime(),
      });

      expect(result).toBe('skipped');
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
    });

    it('handleQueueSlaCrossing omite episodios de cola distintos (re-encolado)', async () => {
      const enteredAt = new Date(Date.now() - 11 * 60_000);
      const snapshot = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: null,
        queueEnteredAt: enteredAt,
      });
      withSnapshotInCache(snapshot);

      const result = await svc.handleQueueSlaCrossing({
        sessionId: snapshot.sessionId,
        level: 'warning',
        queueEnteredAtMs: enteredAt.getTime() - 99_000,
      });

      expect(result).toBe('skipped');
    });

    it('handleQueueSlaCrossing reprograma si el umbral se alargo y aun no se cruza', async () => {
      // Entro hace 2 min; el job esperaba cruce de warning, pero el umbral
      // vigente es 10 min => aun no se alcanza => reprogramar.
      const enteredAt = new Date(Date.now() - 2 * 60_000);
      const snapshot = makeSnapshot({
        attentionMode: 'HUMAN',
        assignedUserId: null,
        queueEnteredAt: enteredAt,
      });
      withSnapshotInCache(snapshot);

      const result = await svc.handleQueueSlaCrossing({
        sessionId: snapshot.sessionId,
        level: 'warning',
        queueEnteredAtMs: enteredAt.getTime(),
      });

      expect(result).toBe('rescheduled');
      expect(
        mockWebsocket.notificarMetaInboxThreadUpsert,
      ).not.toHaveBeenCalled();
      const call = mockQueueSla.add.mock.calls[0];
      expect(call[1].level).toBe('warning');
      // Reprogramado a ~8 min (10 configurados - 2 transcurridos).
      expect(call[2].delay).toBeGreaterThan(7 * 60_000);
      expect(call[2].delay).toBeLessThanOrEqual(8 * 60_000);
    });
  });

  // ──────────────────────────────────────────────
  // getQueueSupervisionSnapshot()
  // ──────────────────────────────────────────────

  describe('getQueueSupervisionSnapshot()', () => {
    it('arma el snapshot: cola ordenada por espera y carga por agente', async () => {
      const youngThread = makeThreadRow({
        sessionId: 'q-young',
        queueEnteredAt: new Date(Date.now() - 2 * 60_000).toISOString(),
      });
      const oldThread = makeThreadRow({
        sessionId: 'q-old',
        queueEnteredAt: new Date(Date.now() - 15 * 60_000).toISOString(),
      });
      const assignedThread = makeThreadRow({
        sessionId: 'taken',
        assignedUserId: 9,
        queueEnteredAt: new Date(Date.now() - 60 * 60_000).toISOString(),
      });
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([youngThread, oldThread, assignedThread])
        .mockResolvedValueOnce([
          {
            userId: 9,
            username: 'agente9',
            displayName: 'Bea R',
            openThreads: 3,
          },
        ]);
      mockSessions.listarUsuariosDisponibles.mockResolvedValue([
        { id: 7, username: 'agente7', nombre: 'Ana', apellido: 'G' },
      ]);

      const snap = await svc.getQueueSupervisionSnapshot();

      // Solo los hilos en cola sin asignar, mayor espera primero.
      expect(snap.queue.total).toBe(2);
      expect(snap.queue.threads[0].sessionId).toBe('q-old');
      expect(snap.queue.threads[1].sessionId).toBe('q-young');
      // Con defaults 10/30: 15 min => warning, 2 min => sin nivel.
      expect(snap.queue.warning).toBe(1);
      expect(snap.queue.critical).toBe(0);
      // Agentes: el conectado sin carga + el desconectado con 3 chats.
      expect(snap.agents.connected).toBe(1);
      expect(snap.agents.zeroLoad).toBe(1);
      const offline = snap.agents.items.find((a) => a.userId === 9);
      expect(offline?.connected).toBe(false);
      expect(offline?.openThreads).toBe(3);
      const online = snap.agents.items.find((a) => a.userId === 7);
      expect(online?.connected).toBe(true);
      expect(online?.displayName).toBe('Ana G');
      // Sin horario configurado la ventana operativa es 24/7.
      expect(snap.slaRunningNow).toBe(true);
      expect(snap.thresholds).toEqual({
        warningMinutes: 10,
        criticalMinutes: 30,
      });
    });
  });
});
