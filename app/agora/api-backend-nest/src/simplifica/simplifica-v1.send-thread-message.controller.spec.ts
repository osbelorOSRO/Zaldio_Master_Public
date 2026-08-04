import { SimplificaV1Controller } from './simplifica-v1.controller';
import { SimplificaBootstrapService } from './services/bootstrap.service';
import { SimplificaDecisionCommitService } from './services/decision-commit.service';
import { SimplificaSlotsService } from './services/slots.service';
import { SimplificaHandoffService } from './services/handoff.service';
import { SimplificaConfigRuntimeService } from './services/config-runtime.service';
import { SimplificaLifecycleService } from './services/lifecycle.service';
import { SimplificaCheckpointMigrationService } from './services/checkpoint-migration.service';
import { MetaInboxService } from '../meta-inbox/meta-inbox.service';
import { SendThreadMessageDto } from '../meta-inbox/dto/send-thread-message.dto';

function makeController() {
  const metaInbox = {
    sendThreadMessage: jest.fn(),
  } as unknown as jest.Mocked<MetaInboxService>;

  const controller = new SimplificaV1Controller(
    {} as unknown as SimplificaBootstrapService,
    {} as unknown as SimplificaDecisionCommitService,
    {} as unknown as SimplificaSlotsService,
    {} as unknown as SimplificaHandoffService,
    metaInbox,
    {} as unknown as SimplificaConfigRuntimeService,
    {} as unknown as SimplificaLifecycleService,
    {} as unknown as SimplificaCheckpointMigrationService,
    {} as any,
  );

  return { controller, metaInbox };
}

/**
 * Mock con estado que replica la semántica real de MetaInboxService.sendThreadMessage
 * (sección 23.11): el envío externo se registra como un "intento" idempotente por
 * idempotencyKey. La PRIMERA vez con una clave nueva se envía al canal (external send
 * real) y se registra el intento; una SEGUNDA llamada con la MISMA idempotencyKey NO
 * reenvía externamente, sólo devuelve el resultado del intento ya registrado. Esto
 * permite probar de verdad la idempotencia (mensaje duplicado no se reenvía) contando
 * los envíos externos efectivos, no sólo las invocaciones del método.
 */
function makeStatefulController() {
  const attempts = new Map<string, Record<string, unknown>>();
  let externalSends = 0;
  let seq = 0;

  const metaInbox = {
    sendThreadMessage: jest.fn(
      async (input: {
        sessionId?: string;
        senderType?: string;
        text?: string;
        idempotencyKey?: string;
      }): Promise<Record<string, unknown>> => {
        // La clave lógica de deduplicación es (sessionId + idempotencyKey).
        const key = `${input.sessionId ?? ''}:${input.idempotencyKey ?? `nokey-${++seq}`}`;
        const existing = attempts.get(key);
        if (existing) {
          // Intento ya registrado: NO se reenvía externamente al canal.
          return existing;
        }
        // Clave nueva: se envía al canal por única vez y se registra el intento.
        externalSends += 1;
        const result: Record<string, unknown> = {
          ok: true,
          externalEventId: `evt-${key}`,
          messageExternalId: `wamid-${externalSends}`,
          occurredAt: new Date('2026-07-20T00:00:00.000Z').toISOString(),
          inReplyToExternalEventId: null,
          thread: { sessionId: input.sessionId, senderType: input.senderType },
        };
        attempts.set(key, result);
        return result;
      },
    ),
  } as unknown as jest.Mocked<MetaInboxService>;

  const controller = new SimplificaV1Controller(
    {} as unknown as SimplificaBootstrapService,
    {} as unknown as SimplificaDecisionCommitService,
    {} as unknown as SimplificaSlotsService,
    {} as unknown as SimplificaHandoffService,
    metaInbox,
    {} as unknown as SimplificaConfigRuntimeService,
    {} as unknown as SimplificaLifecycleService,
    {} as unknown as SimplificaCheckpointMigrationService,
    {} as any,
  );

  return { controller, metaInbox, getExternalSends: () => externalSends };
}

describe('SimplificaV1Controller — send-thread-message (TASK-029)', () => {
  it('delega en MetaInboxService.sendThreadMessage con senderType automation por defecto y trims', async () => {
    const { controller, metaInbox } = makeController();

    const body: SendThreadMessageDto = {
      sessionId: 'sess-1',
      text: '  Hola  ',
      idempotencyKey: 'k-1',
    };
    const delivered = {
      ok: true,
      externalEventId: 'evt-1',
      messageExternalId: 'wamid-1',
      occurredAt: '2026-07-20T00:00:00.000Z',
      inReplyToExternalEventId: null,
      thread: { sessionId: 'sess-1' },
    };
    (metaInbox.sendThreadMessage as jest.Mock).mockResolvedValue(delivered);

    const result = await controller.sendThreadMessage(body);

    // Delegación pura (sin lógica de mensajería duplicada): mismo patrón que la ruta N8N,
    // pero el senderType por defecto para SIMPLIFICA es el sender de automatización 'N8N'
    // ('SIMPLIFICA' no es un senderType válido del esquema: HUMAN | N8N | SYSTEM).
    expect(metaInbox.sendThreadMessage).toHaveBeenCalledTimes(1);
    expect(metaInbox.sendThreadMessage).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      senderType: 'N8N',
      text: 'Hola',
      caption: undefined,
      mediaUrl: undefined,
      idempotencyKey: 'k-1',
    });
    expect(result).toBe(delivered);
  });

  it('respeta el senderType explícito si el llamador lo envía', async () => {
    const { controller, metaInbox } = makeController();
    (metaInbox.sendThreadMessage as jest.Mock).mockResolvedValue({ ok: true });

    await controller.sendThreadMessage({
      sessionId: 'sess-1',
      text: 'x',
      senderType: 'SYSTEM',
    });

    expect(metaInbox.sendThreadMessage).toHaveBeenCalledWith(
      expect.objectContaining({ senderType: 'SYSTEM' }),
    );
  });

  // Criterio de aceptación 1: "mensaje duplicado no se reenvía"
  it('mensaje duplicado (misma idempotencyKey) no se reenvía externamente', async () => {
    const { controller, getExternalSends } = makeStatefulController();

    const payload: SendThreadMessageDto = {
      sessionId: 'sess-1',
      text: 'Hola',
      idempotencyKey: 'k-dup',
    };

    const first = await controller.sendThreadMessage(payload);
    const second = await controller.sendThreadMessage({ ...payload });

    // El efecto de envío externo al canal ocurrió UNA sola vez pese a las dos llamadas.
    expect(getExternalSends()).toBe(1);
    // Ambas respuestas apuntan al mismo intento registrado (mismo externalEventId).
    expect(second.externalEventId).toBe(first.externalEventId);
    expect(second.messageExternalId).toBe(first.messageExternalId);
  });

  it('idempotencyKeys distintas sí producen envíos independientes', async () => {
    const { controller, getExternalSends } = makeStatefulController();

    await controller.sendThreadMessage({
      sessionId: 'sess-1',
      text: 'A',
      idempotencyKey: 'k-a',
    });
    await controller.sendThreadMessage({
      sessionId: 'sess-1',
      text: 'B',
      idempotencyKey: 'k-b',
    });

    expect(getExternalSends()).toBe(2);
  });

  // Criterio de aceptación 2: "confirmación de entrega correcta, no de lectura"
  it('devuelve confirmación de ENTREGA (dispatch), nunca de lectura del cliente', async () => {
    const { controller } = makeStatefulController();

    const result = await controller.sendThreadMessage({
      sessionId: 'sess-1',
      text: 'Hola',
      idempotencyKey: 'k-1',
    });

    // La respuesta expone campos de entrega al canal...
    expect(result).toEqual(
      expect.objectContaining({
        ok: true,
        externalEventId: expect.any(String),
        messageExternalId: expect.any(String),
        occurredAt: expect.any(String),
      }),
    );
    // ...y NO expone ninguna confirmación de lectura del cliente.
    expect(result).not.toHaveProperty('read');
    expect(result).not.toHaveProperty('readAt');
    expect(result).not.toHaveProperty('readReceipt');
    expect(result).not.toHaveProperty('seen');
    expect(result).not.toHaveProperty('seenAt');
  });
});
