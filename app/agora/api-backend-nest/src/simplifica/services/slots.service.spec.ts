import { SimplificaSlotsService } from './slots.service';
import { SimplificaSlotsRepository } from '../repositories/slots.repository';
import { MetaInboxService } from '../../meta-inbox/meta-inbox.service';
import { computeSlotValueFingerprint } from './evaluation-fingerprint.util';

function makeService() {
  const repo = {
    findBySessionAndType: jest.fn(),
    upsert: jest.fn(),
  } as unknown as jest.Mocked<SimplificaSlotsRepository>;
  const metaInbox = {
    getLatestCommercialChecksForSession: jest.fn(),
  } as unknown as jest.Mocked<MetaInboxService>;

  return {
    service: new SimplificaSlotsService(repo, metaInbox),
    repo,
    metaInbox,
  };
}

describe('SimplificaSlotsService', () => {
  it('primera escritura de un slot (sin fila previa) nunca invalida evaluaciones', async () => {
    const { service, repo, metaInbox } = makeService();
    (repo.findBySessionAndType as jest.Mock).mockResolvedValue(null);
    (repo.upsert as jest.Mock).mockResolvedValue({});

    const result = await service.persistOrCorrect({
      sessionId: 'sess-1',
      slotType: 'rut',
      value: '12.345.678-5',
    });

    expect(result).toEqual({ accepted: true, invalidatedEvaluations: [] });
    expect(
      metaInbox.getLatestCommercialChecksForSession,
    ).not.toHaveBeenCalled();
    expect(repo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ wasCorrection: false, slotType: 'rut' }),
    );
  });

  it('reenviar el mismo valor (mismo fingerprint) no cuenta como corrección', async () => {
    const { service, repo, metaInbox } = makeService();
    (repo.findBySessionAndType as jest.Mock).mockResolvedValue({
      fingerprint: computeSlotValueFingerprint('12345678-5'),
    });
    (repo.upsert as jest.Mock).mockResolvedValue({});

    const result = await service.persistOrCorrect({
      sessionId: 'sess-1',
      slotType: 'rut',
      value: '12345678-5',
    });

    expect(result.invalidatedEvaluations).toEqual([]);
    expect(
      metaInbox.getLatestCommercialChecksForSession,
    ).not.toHaveBeenCalled();
    expect(repo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ wasCorrection: false }),
    );
  });

  it('corregir el RUT (fingerprint distinto) invalida los commercial_checks activos de tipo rut', async () => {
    const { service, repo, metaInbox } = makeService();
    (repo.findBySessionAndType as jest.Mock).mockResolvedValue({
      fingerprint: 'fingerprint-anterior-distinto',
    });
    (
      metaInbox.getLatestCommercialChecksForSession as jest.Mock
    ).mockResolvedValue([
      { commercialCheckId: 'chk-rut-1', checkType: 'rut', status: 'queued' },
      {
        commercialCheckId: 'chk-lineas-1',
        checkType: 'lineas',
        status: 'processing',
      },
      { commercialCheckId: 'chk-rut-2', checkType: 'rut', status: 'completed' },
    ]);
    (repo.upsert as jest.Mock).mockResolvedValue({});

    const result = await service.persistOrCorrect({
      sessionId: 'sess-1',
      slotType: 'rut',
      value: '12345678-5',
    });

    // Solo el check 'rut' activo (queued/processing) se invalida; el
    // 'lineas' (otro checkType) y el 'rut' ya completed quedan afuera.
    expect(result.invalidatedEvaluations).toEqual(['chk-rut-1']);
    expect(repo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ wasCorrection: true }),
    );
  });

  it('corregir oferta_seleccionada nunca invalida evaluaciones (no es evaluation-dependent)', async () => {
    const { service, repo, metaInbox } = makeService();
    (repo.findBySessionAndType as jest.Mock).mockResolvedValue({
      fingerprint: 'otro-fingerprint',
    });
    (repo.upsert as jest.Mock).mockResolvedValue({});

    const result = await service.persistOrCorrect({
      sessionId: 'sess-1',
      slotType: 'oferta_seleccionada',
      value: 'E2E1',
    });

    expect(result.invalidatedEvaluations).toEqual([]);
    expect(
      metaInbox.getLatestCommercialChecksForSession,
    ).not.toHaveBeenCalled();
  });

  it('rechaza un RUT inválido antes de tocar el repositorio', async () => {
    const { service, repo } = makeService();

    await expect(
      service.persistOrCorrect({
        sessionId: 'sess-1',
        slotType: 'rut',
        value: '12345678-9',
      }),
    ).rejects.toThrow();
    expect(repo.findBySessionAndType).not.toHaveBeenCalled();
    expect(repo.upsert).not.toHaveBeenCalled();
  });
});
