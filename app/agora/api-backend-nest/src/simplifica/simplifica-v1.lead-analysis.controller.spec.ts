import { SimplificaV1Controller } from './simplifica-v1.controller';
import { SimplificaBootstrapService } from './services/bootstrap.service';
import { SimplificaDecisionCommitService } from './services/decision-commit.service';
import { SimplificaSlotsService } from './services/slots.service';
import { SimplificaHandoffService } from './services/handoff.service';
import { SimplificaConfigRuntimeService } from './services/config-runtime.service';
import { SimplificaLifecycleService } from './services/lifecycle.service';
import { SimplificaCheckpointMigrationService } from './services/checkpoint-migration.service';
import { MetaInboxService } from '../meta-inbox/meta-inbox.service';
import { N8nLeadAnalysisUpsertDto } from '../meta-inbox/dto/n8n-lead-analysis-upsert.dto';
import { SimplificaLeadAnalysisPatchDto } from './dto/lead-analysis.dto';

function makeController() {
  const metaInbox = {
    upsertLeadAnalysisFromN8n: jest.fn(),
    patchLeadAnalysisForSimplifica: jest.fn(),
    patchLeadAnalysisFromN8n: jest.fn(),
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

describe('SimplificaV1Controller — lead-analysis (TASK-030)', () => {
  // Criterio de aceptación: lead_sales_analysis se crea/actualiza vinculado a hilo y trámite.
  it('POST delega en upsertLeadAnalysisFromN8n (create-or-fill vinculado al hilo por sessionId)', async () => {
    const { controller, metaInbox } = makeController();

    const body: N8nLeadAnalysisUpsertDto = {
      sessionId: 'sess-1',
      leadType: 'LEAD',
      purchaseIntent: 'alta',
    };
    const created = { id: 'lsa-1', sessionId: 'sess-1', result: 'EN_PROCESO' };
    (metaInbox.upsertLeadAnalysisFromN8n as jest.Mock).mockResolvedValue(
      created,
    );

    const result = await controller.upsertLeadAnalysis(body);

    // El vínculo con el hilo (y por tanto con el trámite del hilo) es el sessionId:
    // la ruta de servicio hace assertSessionExists(sessionId) antes de escribir.
    expect(metaInbox.upsertLeadAnalysisFromN8n).toHaveBeenCalledTimes(1);
    expect(metaInbox.upsertLeadAnalysisFromN8n).toHaveBeenCalledWith(body);
    expect(result).toBe(created);
  });

  it('POST NO usa la ruta result-capable de SIMPLIFICA (no puede fijar resultado)', async () => {
    const { controller, metaInbox } = makeController();
    (metaInbox.upsertLeadAnalysisFromN8n as jest.Mock).mockResolvedValue({});

    await controller.upsertLeadAnalysis({ sessionId: 'sess-1' });

    expect(metaInbox.patchLeadAnalysisForSimplifica).not.toHaveBeenCalled();
  });

  it('PATCH delega en patchLeadAnalysisForSimplifica con sessionId + body', async () => {
    const { controller, metaInbox } = makeController();

    const body: SimplificaLeadAnalysisPatchDto = {
      leadType: 'LEAD',
      customerType: 'nuevo',
    };
    const updated = { id: 'lsa-1', sessionId: 'sess-1', leadType: 'LEAD' };
    (metaInbox.patchLeadAnalysisForSimplifica as jest.Mock).mockResolvedValue(
      updated,
    );

    const result = await controller.patchLeadAnalysis('sess-1', body);

    expect(metaInbox.patchLeadAnalysisForSimplifica).toHaveBeenCalledTimes(1);
    expect(metaInbox.patchLeadAnalysisForSimplifica).toHaveBeenCalledWith(
      'sess-1',
      body,
    );
    expect(result).toBe(updated);
  });

  // Capacidad exclusiva de SIMPLIFICA (N-P07 bloque 4): fijar result GANADO/PERDIDO.
  it.each(['GANADO', 'PERDIDO'] as const)(
    'PATCH puede fijar result=%s (capacidad exclusiva de SIMPLIFICA)',
    async (result) => {
      const { controller, metaInbox } = makeController();
      (metaInbox.patchLeadAnalysisForSimplifica as jest.Mock).mockResolvedValue(
        { sessionId: 'sess-1', result },
      );

      const body: SimplificaLeadAnalysisPatchDto = { result };
      const out = await controller.patchLeadAnalysis('sess-1', body);

      expect(metaInbox.patchLeadAnalysisForSimplifica).toHaveBeenCalledWith(
        'sess-1',
        expect.objectContaining({ result }),
      );
      expect(out).toEqual(expect.objectContaining({ result }));
    },
  );

  it('PATCH NO usa la ruta N8N (que tiene prohibido tocar result)', async () => {
    const { controller, metaInbox } = makeController();
    (metaInbox.patchLeadAnalysisForSimplifica as jest.Mock).mockResolvedValue(
      {},
    );

    await controller.patchLeadAnalysis('sess-1', { result: 'GANADO' });

    expect(metaInbox.patchLeadAnalysisFromN8n).not.toHaveBeenCalled();
  });
});
