import { config as loadDotenv } from 'dotenv';
loadDotenv();

import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../src/database/prisma/prisma.service';
import { SimplificaCheckpointRepository } from '../src/simplifica/repositories/checkpoint.repository';
import { SimplificaBootstrapRepository } from '../src/simplifica/repositories/bootstrap.repository';
import { SimplificaSlotsRepository } from '../src/simplifica/repositories/slots.repository';
import { SimplificaBootstrapService } from '../src/simplifica/services/bootstrap.service';
import { SimplificaLifecycleService } from '../src/simplifica/services/lifecycle.service';
import { SimplificaTextCatalogRepository } from '../src/simplifica/repositories/text-catalog.repository';
import { SimplificaFlowCatalogRepository } from '../src/simplifica/repositories/flow-catalog.repository';
import { SimplificaPromptCatalogRepository } from '../src/simplifica/repositories/prompt-catalog.repository';
import { SimplificaAdminAuditRepository } from '../src/simplifica/repositories/admin-audit.repository';
import { SimplificaConfigRuntimeService } from '../src/simplifica/services/config-runtime.service';
import { SimplificaDecisionCommitRepository } from '../src/simplifica/repositories/decision-commit.repository';
import { ThreadProjectionMapper } from '../src/simplifica/services/thread-projection.mapper';
import { SimplificaDecisionCommitService } from '../src/simplifica/services/decision-commit.service';

/**
 * E2E que valida el contrato de la API NestJS usada por el Go simplifica-service.
 *
 * Recorre el flujo completo de portabilidad_postpago:
 * bootstrap → clasificación → captura → checks → PRESENT_OFFER → CONFIRMATION → handoff.
 *
 * El Go service (simplifica-service) consume estos endpoints para ejecutar el flujo real.
 * Este test prueba contra BD real (dev.local1) — sin mocks.
 */
describe('SIMPLIFICA API backend — portabilidad_postpago (contra BD real)', () => {
  let prisma: PrismaService;
  let bootstrapService: SimplificaBootstrapService;
  let configRuntime: SimplificaConfigRuntimeService;
  let decisionCommitService: SimplificaDecisionCommitService;

  const sessionId = `e2e-porta-api-${randomUUID()}`;
  const actorId = `e2e-actor-porta-${sessionId}`;
  const seedPromptId = `e2e-prompt-${randomUUID()}`;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService(process.env as any));
    await prisma.onModuleInit();

    const checkpointRepo = new SimplificaCheckpointRepository(prisma);
    const slotsRepo = new SimplificaSlotsRepository(prisma);
    const bootstrapRepo = new SimplificaBootstrapRepository(prisma);
    const textRepo = new SimplificaTextCatalogRepository(prisma);
    const flowRepo = new SimplificaFlowCatalogRepository(prisma);
    const promptRepo = new SimplificaPromptCatalogRepository(prisma);
    const adminAuditRepo = new SimplificaAdminAuditRepository(prisma);
    const lifecycle = new SimplificaLifecycleService(
      textRepo,
      flowRepo,
      promptRepo,
      adminAuditRepo,
    );

    bootstrapService = new SimplificaBootstrapService(
      checkpointRepo,
      slotsRepo,
      bootstrapRepo,
      new ConfigService({}),
      lifecycle,
    );

    configRuntime = new SimplificaConfigRuntimeService(
      textRepo,
      flowRepo,
      promptRepo,
      checkpointRepo,
      lifecycle,
    );

    decisionCommitService = new SimplificaDecisionCommitService(
      new SimplificaDecisionCommitRepository(
        prisma,
        new ThreadProjectionMapper(),
      ),
    );

    await prisma.threads.create({
      data: {
        session_id: sessionId,
        actor_external_id: actorId,
        object_type: 'WHATSAPP',
        thread_status: 'OPEN',
        attention_mode: 'SIMPLIFICA',
      },
    });
    await prisma.$executeRawUnsafe(
      `INSERT INTO simplifica_prompt_catalog (prompt_id, version, content, status) VALUES ($1, 1, 'e2e seed prompt', 'published')`,
      seedPromptId,
    );
  });

  afterAll(async () => {
    for (const table of [
      'simplifica_outbox',
      'simplifica_decisions',
      'simplifica_slots',
      'simplifica_checkpoints',
    ]) {
      await prisma.$executeRawUnsafe(
        `DELETE FROM ${table} WHERE session_id = $1`,
        sessionId,
      );
    }
    await prisma.threads.delete({ where: { session_id: sessionId } });
    await prisma.$executeRawUnsafe(
      'DELETE FROM simplifica_prompt_catalog WHERE prompt_id = $1',
      seedPromptId,
    );
    await prisma.$disconnect();
  });

  it('config/runtime sirve el flow portabilidad_postpago con nodos de oferta', async () => {
    const cfg = await configRuntime.getRuntimeConfig({
      flowId: 'portabilidad_postpago',
    });
    expect(cfg.flowDefinitions).toHaveLength(1);

    const nodes = (cfg.flowDefinitions[0].definition as Record<string, any>)
      .nodes as Record<string, any>;

    expect(nodes['present_offer']).toBeDefined();
    expect(nodes['present_offer'].actions.map((a: any) => a.type)).toContain(
      'PRESENT_OFFER',
    );

    expect(nodes['offer_close']).toBeDefined();
    expect(nodes['offer_close'].negotiatesOffer).toBe(true);
    expect(nodes['offer_close'].transitions.CONFIRMATION).toBe('acepta_oferta');
    expect(nodes['offer_close'].transitions.REJECTION).toBe(
      'resolve_objection',
    );
  });

  it('config/runtime sirve línea nueva con cantidad antes de RUT y evaluación después de ambos slots', async () => {
    const cfg = await configRuntime.getRuntimeConfig({
      flowId: 'linea_nueva',
    });
    expect(cfg.flowDefinitions).toHaveLength(1);

    const nodes = (cfg.flowDefinitions[0].definition as Record<string, any>)
      .nodes as Record<string, any>;

    expect(nodes['ln_clasificacion'].transitions.TRAMITE_INTENT).toBe(
      'ln_captura_cantidad',
    );
    expect(nodes['ln_captura_cantidad'].transitions.FOCUS_ANSWER).toBe(
      'ln_persist_cantidad',
    );
    expect(nodes['ln_persist_cantidad']).toMatchObject({
      type: 'action',
      actions: [
        { type: 'PERSIST_SLOT', payload: { slotType: 'cantidad_lineas' } },
      ],
      next: 'ln_captura_rut',
    });
    expect(nodes['ln_captura_cantidad_con_rut']).toMatchObject({
      type: 'question',
      promptTextId: 'ln_captura_cantidad',
    });
    expect(nodes['ln_captura_cantidad_con_rut'].transitions.FOCUS_ANSWER).toBe(
      'ln_persist_cantidad_con_rut',
    );
    expect(nodes['ln_persist_cantidad_con_rut']).toMatchObject({
      type: 'action',
      actions: [
        { type: 'PERSIST_SLOT', payload: { slotType: 'cantidad_lineas' } },
      ],
      next: 'ln_request_habilitacion',
    });
    expect(nodes['ln_persist_rut'].next).toBe('ln_request_habilitacion');
    expect(nodes['ln_request_habilitacion'].actions).toEqual([
      {
        type: 'REQUEST_EVALUATION',
        payload: {
          checkType: 'habilitacion',
          stageActual: 'check_habilitacion',
        },
      },
    ]);
  });

  it('config/runtime confirma fallback de portabilidad antes de saltar a línea nueva con RUT ya capturado', async () => {
    const cfg = await configRuntime.getRuntimeConfig({
      flowVersion: 1,
    });

    const flowById = new Map(
      cfg.flowDefinitions.map((row) => [
        row.flowId,
        (row.definition as Record<string, any>).nodes as Record<string, any>,
      ]),
    );

    const postpagoNodes = flowById.get('portabilidad_postpago');
    expect(postpagoNodes?.['fallback_linea_nueva']?.next).toBe(
      'ask_linea_nueva',
    );
    expect(postpagoNodes?.['ask_linea_nueva']?.transitions?.CONFIRMATION).toBe(
      'fallback_linea_nueva_crossflow',
    );
    expect(postpagoNodes?.['fallback_linea_nueva_crossflow']).toMatchObject({
      next: 'ln_captura_cantidad_con_rut',
      nextFlowId: 'linea_nueva',
    });

    const prepagoNodes = flowById.get('portabilidad_prepago');
    expect(prepagoNodes?.['pp_fallback_linea_nueva']?.next).toBe(
      'pp_ask_linea_nueva',
    );
    expect(
      prepagoNodes?.['pp_ask_linea_nueva']?.transitions?.CONFIRMATION,
    ).toBe('pp_fallback_linea_nueva_crossflow');
    expect(prepagoNodes?.['pp_fallback_linea_nueva_crossflow']).toMatchObject({
      next: 'ln_captura_cantidad_con_rut',
      nextFlowId: 'linea_nueva',
    });
  });

  it('commit de decision avanza el flujo desde bootstrap hasta handoff', async () => {
    // Bootstrap
    const boot = await bootstrapService.bootstrap({ sessionId, actorId });
    expect(boot.checkpoint.status).toBe('active');
    expect(boot.checkpoint.nodeId).toBe('inicio');

    // Clasificación → portabilidad_postpago
    const dec1 = await decisionCommitService.commit({
      sessionId,
      expectedRevision: 0,
      decision: {
        decisionId: randomUUID(),
        previousNode: 'inicio',
        nextNode: 'captura_lineas',
        flowId: 'portabilidad_postpago',
        events: [{ eventType: 'TRAMITE_INTENT', payload: {} }],
        statePatch: {},
      },
      checkpointPatch: {},
      actions: [
        {
          actionId: randomUUID(),
          type: 'RENDER_TEXT',
          payload: { textId: 'postpago_clasificacion' },
        },
      ],
    } as any);
    expect(dec1.revision).toBe(1);

    // Captura líneas → persist → captura rut → persist → check1 → wait → captura telefonos
    for (let rev = 1; rev < 9; rev++) {
      const transitions = [
        {
          prev: 'captura_lineas',
          next: 'persist_lineas',
          evt: 'FOCUS_ANSWER',
          acts: [
            { type: 'PERSIST_SLOT', payload: { slotType: 'cantidad_lineas' } },
          ],
        },
        { prev: 'persist_lineas', next: 'captura_rut', evt: null, acts: [] },
        {
          prev: 'captura_rut',
          next: 'persist_rut',
          evt: 'SLOT_CANDIDATE',
          acts: [{ type: 'PERSIST_SLOT', payload: { slotType: 'rut' } }],
        },
        {
          prev: 'persist_rut',
          next: 'request_check1',
          evt: null,
          acts: [
            {
              type: 'REQUEST_EVALUATION',
              payload: { checkType: 'rut', stageActual: 'check_1_rut' },
            },
          ],
        },
        { prev: 'request_check1', next: 'wait_check1', evt: null, acts: [] },
        {
          prev: 'wait_check1',
          next: 'captura_telefonos',
          evt: 'EVALUATION_COMPLETED',
          acts: [],
        },
        {
          prev: 'captura_telefonos',
          next: 'persist_telefono',
          evt: 'SLOT_CANDIDATE',
          acts: [{ type: 'PERSIST_SLOT', payload: { slotType: 'telefono' } }],
        },
        {
          prev: 'persist_telefono',
          next: 'request_check2',
          evt: null,
          acts: [
            {
              type: 'REQUEST_EVALUATION',
              payload: { checkType: 'lineas', stageActual: 'check_2_lineas' },
            },
          ],
        },
      ];
      if (rev - 1 >= transitions.length) break;
      const t = transitions[rev - 1];
      const dec = await decisionCommitService.commit({
        sessionId,
        expectedRevision: rev,
        decision: {
          decisionId: randomUUID(),
          previousNode: t.prev,
          nextNode: t.next,
          events: t.evt ? [{ eventType: t.evt, payload: {} }] : [],
          statePatch: {},
        },
        checkpointPatch: {},
        actions: t.acts.map((a) => ({
          actionId: randomUUID(),
          type: a.type,
          payload: a.payload,
        })),
      } as any);
      expect(dec.revision).toBe(rev + 1);
    }

    // Check2 OK → present_offer (PRESENT_OFFER + RENDER_TEXT) → offer_close
    const dec9 = await decisionCommitService.commit({
      sessionId,
      expectedRevision: 9,
      decision: {
        decisionId: randomUUID(),
        previousNode: 'request_check2',
        nextNode: 'wait_check2',
        events: [],
        statePatch: {},
      },
      checkpointPatch: {},
      actions: [],
    } as any);
    expect(dec9.revision).toBe(10);

    const dec10 = await decisionCommitService.commit({
      sessionId,
      expectedRevision: 10,
      decision: {
        decisionId: randomUUID(),
        previousNode: 'wait_check2',
        nextNode: 'present_offer',
        events: [{ eventType: 'EVALUATION_COMPLETED', payload: {} }],
        statePatch: {},
      },
      checkpointPatch: {},
      actions: [],
    } as any);
    expect(dec10.revision).toBe(11);

    // El Go service ejecutaría PRESENT_OFFER + RENDER_TEXT aquí.
    // Este commit simula lo que el Go enviaría después de ejecutar las acciones.
    const dec11 = await decisionCommitService.commit({
      sessionId,
      expectedRevision: 11,
      decision: {
        decisionId: randomUUID(),
        previousNode: 'present_offer',
        nextNode: 'offer_close',
        events: [],
        statePatch: {},
      },
      checkpointPatch: {},
      actions: [
        {
          actionId: randomUUID(),
          type: 'PRESENT_OFFER',
          payload: { kind: 'portabilidad' },
        },
        {
          actionId: randomUUID(),
          type: 'RENDER_TEXT',
          payload: { textId: 'postpago_eligible' },
        },
      ],
    } as any);
    expect(dec11.revision).toBe(12);

    // Verificar que las acciones están en el outbox (el Go service las procesará)
    const outboxRows = await prisma.$queryRawUnsafe<
      Array<{ action_type: string; payload: any }>
    >(
      `SELECT action_type, payload FROM simplifica_outbox WHERE session_id = $1 ORDER BY created_at DESC LIMIT 10`,
      sessionId,
    );
    const types = outboxRows.map((r) => r.action_type);
    expect(types).toContain('PRESENT_OFFER');
    expect(types).toContain('RENDER_TEXT');

    // CONFIRMATION → acepta_oferta → handoff_venta
    const dec12 = await decisionCommitService.commit({
      sessionId,
      expectedRevision: 12,
      decision: {
        decisionId: randomUUID(),
        previousNode: 'offer_close',
        nextNode: 'acepta_oferta',
        events: [{ eventType: 'CONFIRMATION', payload: {} }],
        statePatch: {},
      },
      checkpointPatch: {},
      actions: [
        {
          actionId: randomUUID(),
          type: 'RECORD_OFFER_DECISION',
          payload: { decision: 'acepta' },
        },
      ],
    } as any);
    expect(dec12.revision).toBe(13);

    const dec13 = await decisionCommitService.commit({
      sessionId,
      expectedRevision: 13,
      decision: {
        decisionId: randomUUID(),
        previousNode: 'acepta_oferta',
        nextNode: 'handoff_venta',
        events: [],
        statePatch: {},
      },
      checkpointPatch: { status: 'handed_off' },
      actions: [
        {
          actionId: randomUUID(),
          type: 'RENDER_TEXT',
          payload: { textId: 'postpago_oferta_aceptada' },
        },
      ],
    } as any);
    expect(dec13.revision).toBe(14);
  });
});
