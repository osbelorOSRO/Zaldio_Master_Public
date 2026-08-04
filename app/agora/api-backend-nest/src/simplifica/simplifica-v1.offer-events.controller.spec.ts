import { BadRequestException } from '@nestjs/common';
import { SimplificaV1Controller } from './simplifica-v1.controller';
import { SimplificaBootstrapService } from './services/bootstrap.service';
import { SimplificaDecisionCommitService } from './services/decision-commit.service';
import { SimplificaSlotsService } from './services/slots.service';
import { SimplificaHandoffService } from './services/handoff.service';
import { SimplificaConfigRuntimeService } from './services/config-runtime.service';
import { SimplificaLifecycleService } from './services/lifecycle.service';
import { SimplificaCheckpointMigrationService } from './services/checkpoint-migration.service';
import { MetaInboxService } from '../meta-inbox/meta-inbox.service';
import { N8nOfferContextDto } from '../meta-inbox/dto/n8n-offer-context.dto';
import { N8nOfferEventCreateDto } from '../meta-inbox/dto/n8n-offer-event-create.dto';
import { N8nOfferEventUpdateDto } from '../meta-inbox/dto/n8n-offer-event-update.dto';

function makeController() {
  const metaInbox = {
    getOfferContextForAutomation: jest.fn(),
    getOfferEventById: jest.fn(),
    createOfferEventForAutomation: jest.fn(),
    updateOfferEventForAutomation: jest.fn(),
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

type StoredEvent = {
  id: string;
  sessionId: string;
  stageActual: string;
  tipo: string;
  codigo: string;
  decision: string;
};

/**
 * Mock con estado que replica la semántica real del OfferContextService +
 * OfferContextRepository: `create` inserta una fila nueva (la oferta presentada,
 * decision `indefinido` por defecto) y `update` muta la MISMA fila en sitio por su
 * UUID. Esto permite probar de verdad la idempotencia por acción (la decisión es un
 * campo mutable de un único evento, no un evento nuevo por cada decisión).
 */
function makeStatefulController() {
  const store: StoredEvent[] = [];
  let seq = 0;

  const metaInbox = {
    createOfferEventForAutomation: jest.fn(
      async (input: {
        sessionId: string;
        stageActual: string;
        tipo: string;
        codigo: string;
        decision?: string;
      }): Promise<StoredEvent> => {
        const row: StoredEvent = {
          id: `evt-${++seq}`,
          sessionId: input.sessionId,
          stageActual: input.stageActual,
          tipo: input.tipo,
          codigo: input.codigo,
          decision: (input.decision || 'indefinido').trim().toLowerCase(),
        };
        store.push(row);
        return row;
      },
    ),
    updateOfferEventForAutomation: jest.fn(
      async (
        id: string,
        input: { decision?: string; codigo?: string },
      ): Promise<StoredEvent> => {
        const row = store.find((event) => event.id === id);
        if (!row) throw new BadRequestException(`offer_event_not_found:${id}`);
        if (input.decision) row.decision = input.decision.trim().toLowerCase();
        if (input.codigo?.trim()) row.codigo = input.codigo.trim();
        return row;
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

  return { controller, metaInbox, store };
}

describe('SimplificaV1Controller — offer-events (read side, TASK-025)', () => {
  it('oferta aplicable por trámite se expone correctamente (contexto + candidatos + constraints)', async () => {
    const { controller, metaInbox } = makeController();

    const body: N8nOfferContextDto = {
      sessionId: 'sess-1',
      modo: 'portabilidad',
      lineas: 2,
    };

    const expectedContext = {
      sessionId: 'sess-1',
      modo: 'portabilidad',
      currentOffer: { codigo: 'PLAN_A', nombrePlan: 'Plan A' },
      counterOffers: {
        cheaper: [{ codigo: 'PLAN_B' }],
        sameLevelDifferentLines: [],
        higherLevel: [{ codigo: 'PLAN_C' }],
        matchingRequestedLines: [{ codigo: 'PLAN_D' }],
      },
      constraints: [
        'La portabilidad requiere número activo en la compañía de origen.',
      ],
    };
    (metaInbox.getOfferContextForAutomation as jest.Mock).mockResolvedValue(
      expectedContext,
    );

    const result = await controller.getOfferContext(body);

    // Delegates to the reused OfferContextService (no duplicated commercial logic)
    expect(metaInbox.getOfferContextForAutomation).toHaveBeenCalledWith(body);
    // Returns the context as-is, including the textual constraints list
    expect(result).toBe(expectedContext);
    expect(result).toEqual(
      expect.objectContaining({
        counterOffers: expect.objectContaining({
          cheaper: expect.any(Array),
          sameLevelDifferentLines: expect.any(Array),
          higherLevel: expect.any(Array),
          matchingRequestedLines: expect.any(Array),
        }),
        constraints: expectedContext.constraints,
      }),
    );
  });

  it('oferta no aplicable es rechazada (offer event inexistente propaga el error del servicio)', async () => {
    const { controller, metaInbox } = makeController();

    const missingId = '11111111-1111-1111-1111-111111111111';
    (metaInbox.getOfferEventById as jest.Mock).mockRejectedValue(
      new BadRequestException(`offer_event_not_found:${missingId}`),
    );

    await expect(controller.getOfferEvent(missingId)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(metaInbox.getOfferEventById).toHaveBeenCalledWith(missingId);
  });

  it('offer event existente se devuelve por ID sin lógica adicional', async () => {
    const { controller, metaInbox } = makeController();

    const id = '22222222-2222-2222-2222-222222222222';
    const row = { id, codigo: 'PLAN_A', sessionId: 'sess-1' };
    (metaInbox.getOfferEventById as jest.Mock).mockResolvedValue(row);

    const result = await controller.getOfferEvent(id);

    expect(metaInbox.getOfferEventById).toHaveBeenCalledWith(id);
    expect(result).toBe(row);
  });
});

describe('SimplificaV1Controller — offer-events (write side, TASK-026)', () => {
  it('crea el evento de oferta presentada delegando en el servicio (decisión nace indefinida)', async () => {
    const { controller, metaInbox } = makeController();

    const body: N8nOfferEventCreateDto = {
      sessionId: 'sess-1',
      stageActual: 'intencion_ofertas',
      tipo: 'portabilidad',
      codigo: 'PLAN_A',
    };
    const created = { id: 'evt-1', ...body, decision: 'indefinido' };
    (metaInbox.createOfferEventForAutomation as jest.Mock).mockResolvedValue(
      created,
    );

    const result = await controller.createOfferEvent(body);

    // Delega en el servicio reutilizado (sin lógica de oferta duplicada)
    expect(metaInbox.createOfferEventForAutomation).toHaveBeenCalledWith(body);
    expect(metaInbox.createOfferEventForAutomation).toHaveBeenCalledTimes(1);
    expect(result).toBe(created);
    // La oferta presentada queda auditada con decisión indefinida por defecto
    expect(result).toEqual(expect.objectContaining({ decision: 'indefinido' }));
  });

  it('actualiza la decisión delegando en el servicio con (id, body)', async () => {
    const { controller, metaInbox } = makeController();

    const id = '33333333-3333-3333-3333-333333333333';
    const body: N8nOfferEventUpdateDto = { decision: 'acepta' };
    const updated = { id, codigo: 'PLAN_A', decision: 'acepta' };
    (metaInbox.updateOfferEventForAutomation as jest.Mock).mockResolvedValue(
      updated,
    );

    const result = await controller.updateOfferEvent(id, body);

    expect(metaInbox.updateOfferEventForAutomation).toHaveBeenCalledWith(
      id,
      body,
    );
    expect(result).toBe(updated);
  });

  // Criterio de aceptación 2: "aceptación explícita registrada correctamente"
  it('aceptación explícita registrada correctamente sobre el evento presentado', async () => {
    const { controller, store } = makeStatefulController();

    const presented = await controller.createOfferEvent({
      sessionId: 'sess-1',
      stageActual: 'intencion_ofertas',
      tipo: 'portabilidad',
      codigo: 'PLAN_A',
    });
    expect(presented.decision).toBe('indefinido');

    const accepted = await controller.updateOfferEvent(presented.id, {
      decision: 'acepta',
    });

    // La aceptación explícita queda registrada en el mismo evento presentado
    expect(accepted.id).toBe(presented.id);
    expect(accepted.decision).toBe('acepta');
    expect(store).toHaveLength(1);
    expect(store[0]).toEqual(
      expect.objectContaining({ id: presented.id, decision: 'acepta' }),
    );
  });

  // Criterio de aceptación 1: "evento duplicado no se registra dos veces"
  it('evento duplicado no se registra dos veces (idempotencia por acción)', async () => {
    const { controller, metaInbox, store } = makeStatefulController();

    const presented = await controller.createOfferEvent({
      sessionId: 'sess-1',
      stageActual: 'intencion_ofertas',
      tipo: 'portabilidad',
      codigo: 'PLAN_A',
    });

    // Reaplicar la MISMA acción de aceptación sobre el mismo evento
    const first = await controller.updateOfferEvent(presented.id, {
      decision: 'acepta',
    });
    const second = await controller.updateOfferEvent(presented.id, {
      decision: 'acepta',
    });

    // No se registró un segundo evento: la decisión se muta en sitio sobre una
    // única fila, no se agrega un evento nuevo por cada llamada.
    expect(store).toHaveLength(1);
    expect(metaInbox.createOfferEventForAutomation).toHaveBeenCalledTimes(1);
    expect(first.id).toBe(presented.id);
    expect(second.id).toBe(presented.id);
    expect(second.decision).toBe('acepta');
  });
});
