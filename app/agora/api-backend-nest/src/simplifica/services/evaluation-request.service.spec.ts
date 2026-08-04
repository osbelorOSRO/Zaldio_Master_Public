import { SimplificaEvaluationRequestService } from './evaluation-request.service';
import { SimplificaCommercialCheckRepository } from '../repositories/commercial-check.repository';
import { PrecheckClientService } from '../precheck/precheck-client.gateway';
import { PrecheckTechnicalError } from '../precheck/precheck.errors';
import {
  SIMPLIFICA_EVALUATION_RETRY_JOB_NAME,
  EVALUATION_RETRY_JOB_OPTS,
  SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
  EVALUATION_DEADLINE_BASE_DELAY_MS,
} from '../constants/reconcile.constants';
import { EVALUATION_GATE_MESSAGE_TEXT } from '../constants/evaluation.constants';

function makeService() {
  const repo = {
    createEvaluation: jest.fn(),
    persistJobId: jest.fn(),
    findLiveBySubject: jest.fn(),
  } as unknown as jest.Mocked<SimplificaCommercialCheckRepository>;
  const precheckClient = {
    validate: jest.fn(),
    getStatus: jest.fn(),
    getDecision: jest.fn(),
  } as unknown as jest.Mocked<PrecheckClientService>;
  const metaInbox = { sendSystemText: jest.fn().mockResolvedValue(undefined) };
  const queue = { add: jest.fn() };

  const service = new SimplificaEvaluationRequestService(
    repo,
    precheckClient,
    metaInbox as any,
    queue as any,
  );
  return { service, repo, precheckClient, metaInbox, queue };
}

const baseRow = {
  commercialCheckId: 'cc-1',
  sessionId: 'sess-1',
  checkType: 'rut' as const,
  subject: {},
  precheckJobId: null,
  status: null,
  stageActual: 'linea_nueva',
  nuevoStage: null,
  result: null,
  flowId: 'linea_nueva',
  mode: 'habilitacion' as const,
  inputFingerprint: 'fp-1',
  attempt: 1,
  createdRevision: 0,
  replacedBy: null,
  evaluationStatus: 'requested' as const,
  businessOutcome: null,
  createdAt: new Date('2026-07-20T00:00:00.000Z'),
  updatedAt: new Date('2026-07-20T00:00:00.000Z'),
  completedAt: null,
};

const baseInput = {
  sessionId: 'sess-1',
  flowId: 'linea_nueva',
  mode: 'habilitacion' as const,
  rut: '12345678-9',
};

describe('SimplificaEvaluationRequestService', () => {
  it('checkpoint_not_found -> 404 NOT_FOUND, sin tocar precheck ni la cola', async () => {
    const { service, repo, precheckClient, queue } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'checkpoint_not_found',
    });

    await expect(service.requestEvaluation(baseInput)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(precheckClient.validate).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('AC1: fingerprint duplicado -> reutiliza la fila vigente (no crea job, no encola)', async () => {
    const { service, repo, precheckClient, queue } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'reused',
      row: { ...baseRow, precheckJobId: 'job-old', evaluationStatus: 'queued' },
    });

    const result = await service.requestEvaluation(baseInput);

    expect(result).toEqual({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: true,
      jobId: 'job-old',
    });
    expect(precheckClient.validate).not.toHaveBeenCalled();
    expect(repo.persistJobId).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('flujo feliz: crea fila, crea job en precheck y persiste jobId — precheck empuja la finalización, pero igual agenda el deadline defensivo y avisa el gate de entrada', async () => {
    const { service, repo, precheckClient, metaInbox, queue } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'created',
      row: baseRow,
    });
    precheckClient.validate.mockResolvedValue({ jobId: 'job-1' });
    repo.persistJobId.mockResolvedValue({ ...baseRow, precheckJobId: 'job-1' });

    const result = await service.requestEvaluation(baseInput);

    expect(precheckClient.validate).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      rut: '12345678-9',
      mode: 'habilitacion',
      validationType: 'monoLine',
    });
    expect(repo.persistJobId).toHaveBeenCalledWith('cc-1', 'job-1');
    expect(queue.add).toHaveBeenCalledWith(
      SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
      { commercialCheckId: 'cc-1', attempt: 1 },
      { delay: EVALUATION_DEADLINE_BASE_DELAY_MS, jobId: 'deadline:cc-1:1' },
    );
    expect(metaInbox.sendSystemText).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      text: EVALUATION_GATE_MESSAGE_TEXT,
    });
    expect(result).toEqual({
      commercialCheckId: 'cc-1',
      evaluationStatus: 'queued',
      reused: false,
      jobId: 'job-1',
    });
  });

  it('corrección 2026-08-01: outcome "reused" nunca reenvía el aviso del gate (ya se mandó en el intento original)', async () => {
    const { service, repo, metaInbox } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'reused',
      row: { ...baseRow, precheckJobId: 'job-old', evaluationStatus: 'queued' },
    });

    await service.requestEvaluation(baseInput);

    expect(metaInbox.sendSystemText).not.toHaveBeenCalled();
  });

  it('corrección 2026-08-01: el envío del aviso del gate es best-effort — si falla, la evaluación igual continúa', async () => {
    const { service, repo, precheckClient, metaInbox } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'created',
      row: baseRow,
    });
    metaInbox.sendSystemText.mockRejectedValueOnce(new Error('WhatsApp caído'));
    precheckClient.validate.mockResolvedValue({ jobId: 'job-1' });
    repo.persistJobId.mockResolvedValue({ ...baseRow, precheckJobId: 'job-1' });

    const result = await service.requestEvaluation(baseInput);

    expect(result.jobId).toBe('job-1');
  });

  it('mode habilitacion con lineCount lo persiste en subject y lo manda a precheck', async () => {
    const { service, repo, precheckClient } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'created',
      row: baseRow,
    });
    precheckClient.validate.mockResolvedValue({ jobId: 'job-4' });
    repo.persistJobId.mockResolvedValue(baseRow);

    await service.requestEvaluation({ ...baseInput, lineCount: 3 });

    expect(repo.createEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: expect.objectContaining({ lineCount: 3 }),
      }),
    );
    expect(precheckClient.validate).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      rut: '12345678-9',
      mode: 'habilitacion',
      validationType: 'monoLine',
      lineCount: 3,
    });
  });

  it('mode portabilidad multiLine arma el request de precheck con las líneas', async () => {
    const { service, repo, precheckClient } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'created',
      row: { ...baseRow, mode: 'portabilidad' },
    });
    precheckClient.validate.mockResolvedValue({ jobId: 'job-2' });
    repo.persistJobId.mockResolvedValue(baseRow);

    await service.requestEvaluation({
      ...baseInput,
      mode: 'portabilidad',
      lines: [
        { number: '912345678', type: 'postpago' },
        { number: '911111111', type: 'postpago' },
      ],
    });

    expect(precheckClient.validate).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      rut: '12345678-9',
      mode: 'portabilidad',
      validationType: 'multiLine',
      lines: [
        { number: '912345678', type: 'postpago' },
        { number: '911111111', type: 'postpago' },
      ],
    });
  });

  it('mode portabilidad monoLine manda lineCount cuando el cliente declaro mas lineas que las evaluadas', async () => {
    const { service, repo, precheckClient } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'created',
      row: { ...baseRow, mode: 'portabilidad' },
    });
    precheckClient.validate.mockResolvedValue({ jobId: 'job-2b' });
    repo.persistJobId.mockResolvedValue(baseRow);

    await service.requestEvaluation({
      ...baseInput,
      mode: 'portabilidad',
      lines: [{ number: '912345678', type: 'postpago' }],
      lineCount: 3,
    });

    expect(repo.createEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: expect.objectContaining({ lineCount: 3 }),
      }),
    );
    expect(precheckClient.validate).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      rut: '12345678-9',
      mode: 'portabilidad',
      validationType: 'monoLine',
      lines: [{ number: '912345678', type: 'postpago' }],
      lineCount: 3,
    });
  });

  it('mode salto_rut_linea arma el request de precheck con una sola línea prepago', async () => {
    const { service, repo, precheckClient } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'created',
      row: { ...baseRow, mode: 'salto_rut_linea' },
    });
    precheckClient.validate.mockResolvedValue({ jobId: 'job-3' });
    repo.persistJobId.mockResolvedValue(baseRow);

    await service.requestEvaluation({
      ...baseInput,
      mode: 'salto_rut_linea',
      lines: [{ number: '912345678', type: 'prepago' }],
    });

    expect(precheckClient.validate).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      rut: '12345678-9',
      mode: 'salto_rut_linea',
      validationType: 'saltoMovistar',
      lines: [{ number: '912345678', type: 'prepago' }],
    });
  });

  it('rechaza portabilidad sin líneas (VALIDATION_ERROR, no toca repo/precheck)', async () => {
    const { service, repo, precheckClient } = makeService();

    await expect(
      service.requestEvaluation({ ...baseInput, mode: 'portabilidad' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(repo.createEvaluation).not.toHaveBeenCalled();
    expect(precheckClient.validate).not.toHaveBeenCalled();
  });

  it('rechaza salto_rut_linea con más de una línea (VALIDATION_ERROR)', async () => {
    const { service } = makeService();

    await expect(
      service.requestEvaluation({
        ...baseInput,
        mode: 'salto_rut_linea',
        lines: [
          { number: '911111111', type: 'prepago' },
          { number: '922222222', type: 'prepago' },
        ],
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rechaza habilitacion con líneas (mode sin líneas admitidas)', async () => {
    const { service } = makeService();

    await expect(
      service.requestEvaluation({
        ...baseInput,
        mode: 'habilitacion',
        lines: [{ number: '912345678', type: 'prepago' }],
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('falla técnica de precheck se propaga Y agenda su propio reintento por evento (sin persistir jobId)', async () => {
    const { service, repo, precheckClient, queue } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'created',
      row: baseRow,
    });
    precheckClient.validate.mockRejectedValue(
      new PrecheckTechnicalError(
        'TIMEOUT',
        'precheck validate agotó el tiempo de espera',
      ),
    );

    await expect(service.requestEvaluation(baseInput)).rejects.toBeInstanceOf(
      PrecheckTechnicalError,
    );
    expect(repo.persistJobId).not.toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalledWith(
      SIMPLIFICA_EVALUATION_RETRY_JOB_NAME,
      { commercialCheckId: 'cc-1' },
      { ...EVALUATION_RETRY_JOB_OPTS, jobId: 'cc-1' },
    );
  });

  it('un error NO técnico (no PrecheckTechnicalError) se propaga sin agendar ningún reintento', async () => {
    const { service, repo, precheckClient, queue } = makeService();
    repo.createEvaluation.mockResolvedValue({
      outcome: 'created',
      row: baseRow,
    });
    precheckClient.validate.mockRejectedValue(new Error('unexpected'));

    await expect(service.requestEvaluation(baseInput)).rejects.toThrow(
      'unexpected',
    );
    expect(queue.add).not.toHaveBeenCalled();
  });

  describe('AC2 — job creado pero no persistido se recupera por orden post-commit e idempotencia', () => {
    it('si persistJobId falla (proceso "muere" tras crear el job en precheck), el polling NUNCA se encola y el error se propaga', async () => {
      const { service, repo, precheckClient, queue } = makeService();
      repo.createEvaluation.mockResolvedValue({
        outcome: 'created',
        row: baseRow,
      });
      precheckClient.validate.mockResolvedValue({ jobId: 'job-crashed' });
      repo.persistJobId.mockRejectedValue(new Error('db connection lost'));

      await expect(service.requestEvaluation(baseInput)).rejects.toThrow(
        'db connection lost',
      );

      // Paso 3 (fila) ya había comprometido antes del crash — eso lo prueba
      // el repositorio (commercial-check.repository.spec.ts). Acá se prueba
      // el lado del servicio: el paso 6 (encolar) jamás se alcanza si el
      // paso 5 (persistir jobId) no confirmó.
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('reintentar tras el crash es idempotente: no crea una fila nueva ni un job nuevo, reutiliza la vigente', async () => {
      const { service, repo, precheckClient, queue } = makeService();

      // La fila sigue "requested" (sin jobId) porque el proceso murió antes
      // de persistir — sigue siendo "vigente" (AC1), así que el repositorio
      // la reutiliza en el segundo intento en vez de duplicar.
      repo.createEvaluation.mockResolvedValue({
        outcome: 'reused',
        row: { ...baseRow, evaluationStatus: 'requested', precheckJobId: null },
      });

      const result = await service.requestEvaluation(baseInput);

      expect(result).toEqual({
        commercialCheckId: 'cc-1',
        evaluationStatus: 'requested',
        reused: true,
        jobId: null,
      });
      expect(repo.createEvaluation).toHaveBeenCalledTimes(1);
      expect(precheckClient.validate).not.toHaveBeenCalled();
      expect(repo.persistJobId).not.toHaveBeenCalled();
      expect(queue.add).not.toHaveBeenCalled();
    });
  });

  describe('resumeRequestedEvaluation (TASK-024, Camino A — sin precheckJobId)', () => {
    it('repite el paso 4-5: crea job en precheck y persiste jobId — precheck empuja la finalización, pero igual agenda el deadline defensivo', async () => {
      const { service, repo, precheckClient, queue } = makeService();
      precheckClient.validate.mockResolvedValue({ jobId: 'job-resumed' });

      const result = await service.resumeRequestedEvaluation({
        ...baseRow,
        subject: { rut: '12345678-9', lines: [] },
      });

      expect(precheckClient.validate).toHaveBeenCalledWith({
        sessionId: 'sess-1',
        rut: '12345678-9',
        mode: 'habilitacion',
        validationType: 'monoLine',
      });
      expect(repo.persistJobId).toHaveBeenCalledWith('cc-1', 'job-resumed');
      expect(queue.add).toHaveBeenCalledWith(
        SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
        { commercialCheckId: 'cc-1', attempt: 1 },
        { delay: EVALUATION_DEADLINE_BASE_DELAY_MS, jobId: 'deadline:cc-1:1' },
      );
      expect(result).toEqual({ jobId: 'job-resumed' });
    });

    it('recupera lineCount desde subject (no se pierde en el reintento del reconciliador)', async () => {
      const { service, precheckClient } = makeService();
      precheckClient.validate.mockResolvedValue({ jobId: 'job-resumed-2' });

      await service.resumeRequestedEvaluation({
        ...baseRow,
        subject: { rut: '12345678-9', lines: [], lineCount: 3 },
      });

      expect(precheckClient.validate).toHaveBeenCalledWith({
        sessionId: 'sess-1',
        rut: '12345678-9',
        mode: 'habilitacion',
        validationType: 'monoLine',
        lineCount: 3,
      });
    });

    it('mode nulo lanza sin tocar precheck ni la cola', async () => {
      const { service, precheckClient, queue } = makeService();

      await expect(
        service.resumeRequestedEvaluation({
          ...baseRow,
          mode: null,
          subject: { rut: '12345678-9' },
        }),
      ).rejects.toThrow(/mode nulo/);
      expect(precheckClient.validate).not.toHaveBeenCalled();
      expect(queue.add).not.toHaveBeenCalled();
    });
  });
});
