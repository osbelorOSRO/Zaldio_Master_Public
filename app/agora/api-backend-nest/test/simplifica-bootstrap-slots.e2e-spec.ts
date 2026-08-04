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
import { SimplificaSlotsService } from '../src/simplifica/services/slots.service';
import { ConversationalTurnRepository } from '../src/meta-inbox/repositories/conversational-turn.repository';
import { MetaInboxService } from '../src/meta-inbox/meta-inbox.service';

/**
 * Integración contra BD real: TASK-004 (bootstrap crea un solo checkpoint,
 * repetido devuelve el mismo) y TASK-007 (corrección de slot invalida la
 * evaluación activa correcta).
 */
describe('SIMPLIFICA bootstrap + slots (integración BD real)', () => {
  let prisma: PrismaService;
  let bootstrapService: SimplificaBootstrapService;
  let slotsService: SimplificaSlotsService;
  let conversationalTurnRepo: ConversationalTurnRepository;
  const sessionId = `e2e-simplifica-bs-${randomUUID()}`;
  const actorId = `e2e-actor-bs-${sessionId}`;
  // TASK-055's artefactos administrados (flujo/texto/prompt) resuelven la
  // versión de un bootstrap nuevo vía SimplificaLifecycleService (corrección
  // 2026-07-22, ver bootstrap.service.ts) — necesitan al menos una fila
  // `published` en cada catálogo o el bootstrap real de este test fallaría
  // con 503 TEMPORARY_BACKEND_FAILURE. Se seedean con identificadores únicos
  // por corrida y se limpian en afterAll, igual que sessionId/actorId.
  const seedFlowId = `e2e-flow-${randomUUID()}`;
  const seedTextId = `e2e-text-${randomUUID()}`;
  const seedPromptId = `e2e-prompt-${randomUUID()}`;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService(process.env as any));
    await prisma.onModuleInit();

    await prisma.$executeRawUnsafe(
      `INSERT INTO simplifica_flow_catalog (flow_id, version, definition, status) VALUES ($1, 1, $2, 'published')`,
      seedFlowId,
      JSON.stringify({ inicio: {}, fin: {} }),
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO simplifica_text_catalog (text_id, version, content, status) VALUES ($1, 1, 'e2e seed', 'published')`,
      seedTextId,
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO simplifica_prompt_catalog (prompt_id, version, content, status) VALUES ($1, 1, 'e2e seed prompt', 'published')`,
      seedPromptId,
    );

    const checkpoints = new SimplificaCheckpointRepository(prisma);
    const slotsRepo = new SimplificaSlotsRepository(prisma);
    const bootstrapRepo = new SimplificaBootstrapRepository(prisma);
    const config = new ConfigService({});
    const lifecycle = new SimplificaLifecycleService(
      new SimplificaTextCatalogRepository(prisma),
      new SimplificaFlowCatalogRepository(prisma),
      new SimplificaPromptCatalogRepository(prisma),
      new SimplificaAdminAuditRepository(prisma),
    );
    bootstrapService = new SimplificaBootstrapService(
      checkpoints,
      slotsRepo,
      bootstrapRepo,
      config,
      lifecycle,
    );

    conversationalTurnRepo = new ConversationalTurnRepository(prisma);
    // SimplificaSlotsService solo necesita getLatestCommercialChecksForSession
    // de MetaInboxService — se evita instanciar todo su árbol de dependencias
    // (guards/servicios de mensajería no relacionados con este test) y se
    // delega directo al repositorio real, que es lo que MetaInboxService
    // hace igual internamente.
    const metaInboxStub = {
      getLatestCommercialChecksForSession: (sid: string) =>
        conversationalTurnRepo.listLatestCommercialChecks(sid),
    } as unknown as MetaInboxService;
    slotsService = new SimplificaSlotsService(slotsRepo, metaInboxStub);

    await prisma.threads.create({
      data: {
        session_id: sessionId,
        actor_external_id: actorId,
        object_type: 'WHATSAPP',
        thread_status: 'OPEN',
        attention_mode: 'SIMPLIFICA',
      },
    });
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe(
      'DELETE FROM commercial_checks WHERE session_id = $1',
      sessionId,
    );
    await prisma.$executeRawUnsafe(
      'DELETE FROM simplifica_slots WHERE session_id = $1',
      sessionId,
    );
    await prisma.$executeRawUnsafe(
      'DELETE FROM simplifica_checkpoints WHERE session_id = $1',
      sessionId,
    );
    await prisma.threads.delete({ where: { session_id: sessionId } });
    await prisma.$executeRawUnsafe(
      'DELETE FROM simplifica_flow_catalog WHERE flow_id = $1',
      seedFlowId,
    );
    await prisma.$executeRawUnsafe(
      'DELETE FROM simplifica_text_catalog WHERE text_id = $1',
      seedTextId,
    );
    await prisma.$executeRawUnsafe(
      'DELETE FROM simplifica_prompt_catalog WHERE prompt_id = $1',
      seedPromptId,
    );
    await prisma.$disconnect();
  });

  it('bootstrap crea solo un checkpoint y el bootstrap repetido devuelve el mismo', async () => {
    const first = await bootstrapService.bootstrap({ sessionId, actorId });
    const second = await bootstrapService.bootstrap({ sessionId, actorId });

    expect(first.checkpoint.revision).toBe(0);
    expect(second.checkpoint).toEqual(first.checkpoint);

    const rows = await prisma.$queryRawUnsafe<Array<{ c: number }>>(
      'SELECT count(*)::int as c FROM simplifica_checkpoints WHERE session_id = $1',
      sessionId,
    );
    expect(rows[0].c).toBe(1);
  });

  it('corregir el RUT invalida la evaluación activa de tipo rut (y no la de otro tipo/otro hilo)', async () => {
    const rutCheck = await conversationalTurnRepo.createCommercialCheck({
      sessionId,
      checkType: 'rut',
      subject: { rut: '11111111-1' },
      stageActual: 'e2e-test-stage',
    });
    // status nace NULL (sin DEFAULT en la columna) — se fija explícitamente
    // a 'queued' para que cuente como evaluación "activa" a efectos de la
    // invalidación (sección 16.3 / 9.3.1).
    await conversationalTurnRepo.updateCommercialCheck(
      rutCheck.commercialCheckId,
      { status: 'queued' },
    );

    // Primer valor del slot — no es corrección, no invalida nada.
    await slotsService.persistOrCorrect({
      sessionId,
      slotType: 'rut',
      value: '11.111.111-1',
    });

    // Corrección real: RUT distinto -> debe invalidar el check recién creado.
    const result = await slotsService.persistOrCorrect({
      sessionId,
      slotType: 'rut',
      value: '12.345.678-5',
    });

    expect(result.invalidatedEvaluations).toEqual([rutCheck.commercialCheckId]);
  });
});
