import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SimplificaController } from './simplifica.controller';
import { MetaInboxService } from '../meta-inbox/meta-inbox.service';
import { SimplificaEvaluationRequestService } from './services/evaluation-request.service';
import { SimplificaBootstrapRepository } from './repositories/bootstrap.repository';
import { SimplificaSlotsRepository } from './repositories/slots.repository';
import { SlotRow } from './repositories/slots.repository';
import { SimplificaCheckpointRepository } from './repositories/checkpoint.repository';

function slot(slotType: string, normalizedValue: unknown): SlotRow {
  return {
    slotId: `slot-${slotType}`,
    sessionId: 'sess-1',
    slotType: slotType as SlotRow['slotType'],
    rawValue: String(normalizedValue),
    normalizedValue,
    fingerprint: 'fp',
    correctionCount: 0,
    createdAt: new Date('2026-07-20T00:00:00.000Z'),
    updatedAt: new Date('2026-07-20T00:00:00.000Z'),
  };
}

function makeController() {
  const metaInbox = {
    createCommercialCheckForAutomation: jest.fn(),
    getLatestCommercialChecksForSession: jest.fn(),
  } as unknown as jest.Mocked<MetaInboxService>;
  const evaluationRequest = {
    requestEvaluation: jest.fn(),
  } as unknown as jest.Mocked<SimplificaEvaluationRequestService>;
  const bootstrapRepo = {
    findThreadBySessionId: jest.fn(),
  } as unknown as jest.Mocked<SimplificaBootstrapRepository>;
  const slotsRepo = {
    findBySessionAndType: jest.fn(),
    findAllBySession: jest.fn(),
  } as unknown as jest.Mocked<SimplificaSlotsRepository>;
  const checkpointRepo = {
    findBySessionId: jest.fn(),
  } as unknown as jest.Mocked<SimplificaCheckpointRepository>;

  const controller = new SimplificaController(
    metaInbox,
    evaluationRequest,
    bootstrapRepo,
    slotsRepo,
    checkpointRepo,
  );
  return {
    controller,
    metaInbox,
    evaluationRequest,
    bootstrapRepo,
    slotsRepo,
    checkpointRepo,
  };
}

const activeThread = {
  sessionId: 'sess-1',
  actorExternalId: 'actor-1',
  objectType: 'WHATSAPP',
  sourceChannel: 'whatsapp',
  threadStatus: 'OPEN',
  threadStage: 'linea_nueva',
  attentionMode: 'SIMPLIFICA',
};

describe('SimplificaController — createCommercialCheck (checkType rut/lineas, Check1/Check2 de portabilidad postpago — camino activo, sin cambios)', () => {
  it('Check1 (checkType rut, stageActual check_1_rut): mode habilitacion, sin líneas, flowId portabilidad_postpago', async () => {
    const { controller, bootstrapRepo, slotsRepo, evaluationRequest } =
      makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([slot('rut', '12345678-9')]);
    evaluationRequest.requestEvaluation.mockResolvedValue({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: false,
      jobId: 'job-1',
    });

    await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'rut',
      subject: {},
      stageActual: 'check_1_rut',
    } as any);

    expect(evaluationRequest.requestEvaluation).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      flowId: 'portabilidad_postpago',
      mode: 'habilitacion',
      rut: '12345678-9',
      lines: undefined,
      lineCount: undefined,
    });
  });

  it('Check2 (checkType lineas, stageActual check_2_lineas): mode portabilidad con las líneas telefono tipadas postpago', async () => {
    const { controller, bootstrapRepo, slotsRepo, evaluationRequest } =
      makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([
      slot('rut', '12345678-9'),
      slot('telefono', '912345678'),
    ]);
    evaluationRequest.requestEvaluation.mockResolvedValue({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: false,
      jobId: 'job-1',
    });

    await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'lineas',
      subject: {},
      stageActual: 'check_2_lineas',
    } as any);

    expect(evaluationRequest.requestEvaluation).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      flowId: 'portabilidad_postpago',
      mode: 'portabilidad',
      rut: '12345678-9',
      lines: [{ number: '912345678', type: 'postpago' }],
      lineCount: undefined,
    });
  });

  it('Check2 mono portabilidad: reenvia cantidad_lineas aunque solo exista una linea evaluada', async () => {
    const { controller, bootstrapRepo, slotsRepo, evaluationRequest } =
      makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([
      slot('rut', '12345678-9'),
      slot('telefono', '912345678'),
      slot('cantidad_lineas', 3),
    ]);
    evaluationRequest.requestEvaluation.mockResolvedValue({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: false,
      jobId: 'job-1',
    });

    await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'lineas',
      subject: {},
      stageActual: 'check_2_lineas',
    } as any);

    expect(evaluationRequest.requestEvaluation).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      flowId: 'portabilidad_postpago',
      mode: 'portabilidad',
      rut: '12345678-9',
      lines: [{ number: '912345678', type: 'postpago' }],
      lineCount: 3,
    });
  });

  it('Check1 con thread no encontrado: cae al fallback de automatización sin evaluación (no lanza, comportamiento preservado)', async () => {
    const { controller, bootstrapRepo, metaInbox } = makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(null);
    metaInbox.createCommercialCheckForAutomation.mockResolvedValue({
      legacy: true,
    } as any);

    const result = await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'rut',
      subject: {},
      stageActual: 'check_1_rut',
    } as any);

    expect(result).toEqual({ legacy: true });
    expect(metaInbox.createCommercialCheckForAutomation).toHaveBeenCalled();
  });

  it('Check2 con RUT no encontrado en slots: cae al fallback de automatización sin evaluación (no lanza, comportamiento preservado)', async () => {
    const { controller, bootstrapRepo, slotsRepo, metaInbox } =
      makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(null);
    metaInbox.createCommercialCheckForAutomation.mockResolvedValue({
      legacy: true,
    } as any);

    const result = await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'lineas',
      subject: {},
      stageActual: 'check_2_lineas',
    } as any);

    expect(result).toEqual({ legacy: true });
    expect(metaInbox.createCommercialCheckForAutomation).toHaveBeenCalled();
  });

  it('si requestEvaluation falla en Check1, cae al fallback de automatización sin evaluación (no relanza, comportamiento preservado)', async () => {
    const {
      controller,
      bootstrapRepo,
      slotsRepo,
      evaluationRequest,
      metaInbox,
    } = makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([slot('rut', '12345678-9')]);
    evaluationRequest.requestEvaluation.mockRejectedValue(
      new Error('precheck unreachable'),
    );
    metaInbox.createCommercialCheckForAutomation.mockResolvedValue({
      legacy: true,
    } as any);

    const result = await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'rut',
      subject: {},
      stageActual: 'check_1_rut',
    } as any);

    expect(result).toEqual({ legacy: true });
    expect(metaInbox.createCommercialCheckForAutomation).toHaveBeenCalled();
  });
});

describe('SimplificaController — createCommercialCheck (checkType lineas, portabilidad_prepago vs postpago vía checkpoint.flowId — fix 2026-07-27)', () => {
  it('Check2 con checkpoint.flowId=portabilidad_prepago: líneas tipadas prepago, flowId portabilidad_prepago', async () => {
    const {
      controller,
      bootstrapRepo,
      slotsRepo,
      checkpointRepo,
      evaluationRequest,
    } = makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([
      slot('rut', '12345678-9'),
      slot('telefono', '912345678'),
    ]);
    checkpointRepo.findBySessionId.mockResolvedValue({
      flowId: 'portabilidad_prepago',
    } as any);
    evaluationRequest.requestEvaluation.mockResolvedValue({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: false,
      jobId: 'job-1',
    });

    await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'lineas',
      subject: {},
      stageActual: 'check_2_lineas',
    } as any);

    expect(evaluationRequest.requestEvaluation).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      flowId: 'portabilidad_prepago',
      mode: 'portabilidad',
      rut: '12345678-9',
      lines: [{ number: '912345678', type: 'prepago' }],
      lineCount: undefined,
    });
  });

  it('Check2 sin checkpoint (no encontrado): sigue tipando postpago por defecto, comportamiento preservado', async () => {
    const {
      controller,
      bootstrapRepo,
      slotsRepo,
      checkpointRepo,
      evaluationRequest,
    } = makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([
      slot('rut', '12345678-9'),
      slot('telefono', '912345678'),
    ]);
    checkpointRepo.findBySessionId.mockResolvedValue(null);
    evaluationRequest.requestEvaluation.mockResolvedValue({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: false,
      jobId: 'job-1',
    });

    await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'lineas',
      subject: {},
      stageActual: 'check_2_lineas',
    } as any);

    expect(evaluationRequest.requestEvaluation).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      flowId: 'portabilidad_postpago',
      mode: 'portabilidad',
      rut: '12345678-9',
      lines: [{ number: '912345678', type: 'postpago' }],
      lineCount: undefined,
    });
  });

  it('Check1 (checkType rut) con checkpoint.flowId=portabilidad_prepago: mode habilitacion sin líneas, no se ve afectado por el tipo de línea', async () => {
    const {
      controller,
      bootstrapRepo,
      slotsRepo,
      checkpointRepo,
      evaluationRequest,
    } = makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([slot('rut', '12345678-9')]);
    checkpointRepo.findBySessionId.mockResolvedValue({
      flowId: 'portabilidad_prepago',
    } as any);
    evaluationRequest.requestEvaluation.mockResolvedValue({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: false,
      jobId: 'job-1',
    });

    await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'rut',
      subject: {},
      stageActual: 'check_1_rut',
    } as any);

    expect(evaluationRequest.requestEvaluation).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      flowId: 'portabilidad_prepago',
      mode: 'habilitacion',
      rut: '12345678-9',
      lines: undefined,
      lineCount: undefined,
    });
  });
});

describe('SimplificaController — createCommercialCheck (checkType habilitacion)', () => {
  it('resuelve flowId linea_nueva y manda el lineCount del slot cantidad_lineas a requestEvaluation', async () => {
    const { controller, bootstrapRepo, slotsRepo, evaluationRequest } =
      makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([
      slot('rut', '12345678-9'),
      slot('cantidad_lineas', 3),
    ]);
    evaluationRequest.requestEvaluation.mockResolvedValue({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: false,
      jobId: 'job-1',
    });

    await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'habilitacion',
      subject: {},
      stageActual: 'check_habilitacion',
    } as any);

    expect(evaluationRequest.requestEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'sess-1',
        flowId: 'linea_nueva',
        mode: 'habilitacion',
        rut: '12345678-9',
        lineCount: 3,
      }),
    );
  });

  it('cantidad_lineas persistida como string numérica también se resuelve (slots quedan como texto)', async () => {
    const { controller, bootstrapRepo, slotsRepo, evaluationRequest } =
      makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([
      slot('rut', '12345678-9'),
      slot('cantidad_lineas', '2'),
    ]);
    evaluationRequest.requestEvaluation.mockResolvedValue({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: false,
      jobId: 'job-1',
    });

    await controller.createCommercialCheck({
      sessionId: 'sess-1',
      checkType: 'habilitacion',
      subject: {},
      stageActual: 'check_habilitacion',
    } as any);

    expect(evaluationRequest.requestEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({ lineCount: 2 }),
    );
  });

  it('sin slot cantidad_lineas lanza BadRequestException y no llega a requestEvaluation', async () => {
    const { controller, bootstrapRepo, slotsRepo, evaluationRequest } =
      makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([slot('rut', '12345678-9')]);

    await expect(
      controller.createCommercialCheck({
        sessionId: 'sess-1',
        checkType: 'habilitacion',
        subject: {},
        stageActual: 'check_habilitacion',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(evaluationRequest.requestEvaluation).not.toHaveBeenCalled();
  });

  it('thread no encontrado lanza NotFoundException en vez de caer al fallback de automatización sin evaluación', async () => {
    const { controller, bootstrapRepo, metaInbox } = makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(null);

    await expect(
      controller.createCommercialCheck({
        sessionId: 'sess-1',
        checkType: 'habilitacion',
        subject: {},
        stageActual: 'check_habilitacion',
      } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(metaInbox.createCommercialCheckForAutomation).not.toHaveBeenCalled();
  });

  it('RUT no encontrado en slots lanza BadRequestException en vez de caer al fallback de automatización sin evaluación', async () => {
    const { controller, bootstrapRepo, slotsRepo, metaInbox } =
      makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(null);

    await expect(
      controller.createCommercialCheck({
        sessionId: 'sess-1',
        checkType: 'habilitacion',
        subject: {},
        stageActual: 'check_habilitacion',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(metaInbox.createCommercialCheckForAutomation).not.toHaveBeenCalled();
  });

  it('si requestEvaluation falla, el error se propaga sin caer al fallback de automatización sin evaluación', async () => {
    const {
      controller,
      bootstrapRepo,
      slotsRepo,
      evaluationRequest,
      metaInbox,
    } = makeController();
    bootstrapRepo.findThreadBySessionId.mockResolvedValue(activeThread);
    slotsRepo.findBySessionAndType.mockResolvedValue(slot('rut', '12345678-9'));
    slotsRepo.findAllBySession.mockResolvedValue([
      slot('rut', '12345678-9'),
      slot('cantidad_lineas', 1),
    ]);
    evaluationRequest.requestEvaluation.mockRejectedValue(
      new Error('precheck unreachable'),
    );

    await expect(
      controller.createCommercialCheck({
        sessionId: 'sess-1',
        checkType: 'habilitacion',
        subject: {},
        stageActual: 'check_habilitacion',
      } as any),
    ).rejects.toThrow('precheck unreachable');
    expect(metaInbox.createCommercialCheckForAutomation).not.toHaveBeenCalled();
  });
});
