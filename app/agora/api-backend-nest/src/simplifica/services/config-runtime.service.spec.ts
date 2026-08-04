import { SimplificaCheckpointRepository } from '../repositories/checkpoint.repository';
import { SimplificaFlowCatalogRepository } from '../repositories/flow-catalog.repository';
import { SimplificaPromptCatalogRepository } from '../repositories/prompt-catalog.repository';
import { SimplificaTextCatalogRepository } from '../repositories/text-catalog.repository';
import { SimplificaConfigRuntimeService } from './config-runtime.service';
import { SimplificaLifecycleService } from './lifecycle.service';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';

function makeService(currentPublishedVersion = 3) {
  const textCatalog = {
    findByVersion: jest.fn().mockResolvedValue([]),
  } as unknown as jest.Mocked<SimplificaTextCatalogRepository>;
  const flowCatalog = {
    findByVersion: jest.fn().mockResolvedValue([]),
  } as unknown as jest.Mocked<SimplificaFlowCatalogRepository>;
  const promptCatalog = {
    findByVersion: jest.fn().mockResolvedValue([]),
  } as unknown as jest.Mocked<SimplificaPromptCatalogRepository>;
  const checkpoints = {
    findBySessionId: jest.fn(),
  } as unknown as jest.Mocked<SimplificaCheckpointRepository>;
  const lifecycle = {
    resolveCurrentPublishedVersion: jest
      .fn()
      .mockResolvedValue(currentPublishedVersion),
  } as unknown as jest.Mocked<SimplificaLifecycleService>;

  const service = new SimplificaConfigRuntimeService(
    textCatalog,
    flowCatalog,
    promptCatalog,
    checkpoints,
    lifecycle,
  );
  return {
    service,
    textCatalog,
    flowCatalog,
    promptCatalog,
    checkpoints,
    lifecycle,
  };
}

function textRow(overrides: Record<string, unknown> = {}) {
  return {
    textCatalogId: 'tc-1',
    textId: 'welcome.greeting',
    version: 1,
    content: 'Hola',
    channel: null,
    status: 'published',
    createdAt: new Date('2026-07-19T00:00:00.000Z'),
    updatedAt: new Date('2026-07-19T00:00:00.000Z'),
    ...overrides,
  };
}

function flowRow(overrides: Record<string, unknown> = {}) {
  return {
    flowCatalogId: 'fc-1',
    flowId: 'portabilidad_postpago',
    version: 1,
    definition: { inicio: {}, fin: {} },
    status: 'published',
    createdAt: new Date('2026-07-22T00:00:00.000Z'),
    updatedAt: new Date('2026-07-22T00:00:00.000Z'),
    ...overrides,
  };
}

function promptRow(overrides: Record<string, unknown> = {}) {
  return {
    promptCatalogId: 'pc-1',
    promptId: 'resolutor.system',
    version: 1,
    content: 'Eres un asistente comercial de Movistar Chile.',
    status: 'published',
    createdAt: new Date('2026-07-22T00:00:00.000Z'),
    updatedAt: new Date('2026-07-22T00:00:00.000Z'),
    ...overrides,
  };
}

function baseCheckpoint(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: 'sess-1',
    textCatalogVersion: 2,
    flowVersion: 2,
    promptVersion: 2,
    ...overrides,
  };
}

describe('SimplificaConfigRuntimeService', () => {
  it('devuelve filas reales de texto (no placeholder) para la versión resuelta', async () => {
    const { service, textCatalog } = makeService(3);
    (textCatalog.findByVersion as jest.Mock).mockResolvedValue([
      textRow({ textId: 'a', content: 'texto A', version: 3 }),
      textRow({
        textId: 'b',
        content: 'texto B',
        version: 3,
        channel: 'whatsapp',
      }),
    ]);

    const result = await service.getRuntimeConfig({});

    expect(result.textCatalogVersion).toBe(3);
    expect(result.textCatalog).toEqual([
      { textId: 'a', content: 'texto A', channel: null },
      { textId: 'b', content: 'texto B', channel: 'whatsapp' },
    ]);
    // offerCatalogSnapshot/eligibilityTree* quedan null: fuera de alcance
    // de TASK-055 (ver docstring de ConfigRuntimeResponse).
    expect(result.offerCatalogSnapshot).toBeNull();
    expect(result.eligibilityTreeVersion).toBeNull();
    expect(result.eligibilityTrees).toBeNull();
  });

  it('devuelve filas reales de flujo y prompt (TASK-055, ya no null)', async () => {
    const { service, flowCatalog, promptCatalog } = makeService(3);
    (flowCatalog.findByVersion as jest.Mock).mockResolvedValue([
      flowRow({ flowId: 'portabilidad_postpago', version: 3 }),
      flowRow({
        flowId: 'linea_nueva',
        version: 3,
        definition: { inicio: {} },
      }),
    ]);
    (promptCatalog.findByVersion as jest.Mock).mockResolvedValue([
      promptRow({ promptId: 'resolutor.system', version: 3 }),
    ]);

    const result = await service.getRuntimeConfig({});

    expect(result.flowVersion).toBe(3);
    expect(result.flowDefinitions).toEqual([
      { flowId: 'portabilidad_postpago', definition: { inicio: {}, fin: {} } },
      { flowId: 'linea_nueva', definition: { inicio: {} } },
    ]);
    expect(result.promptVersion).toBe(3);
    expect(result.promptCatalog).toEqual([
      {
        promptId: 'resolutor.system',
        content: 'Eres un asistente comercial de Movistar Chile.',
      },
    ]);
  });

  it('flowId en el query filtra flowDefinitions a solo ese flujo (sección 16.7)', async () => {
    const { service, flowCatalog } = makeService(1);
    (flowCatalog.findByVersion as jest.Mock).mockResolvedValue([
      flowRow({ flowId: 'portabilidad_postpago' }),
      flowRow({ flowId: 'linea_nueva' }),
    ]);

    const result = await service.getRuntimeConfig({ flowId: 'linea_nueva' });

    expect(result.flowDefinitions).toHaveLength(1);
    expect(result.flowDefinitions[0].flowId).toBe('linea_nueva');
  });

  it('sin params usa la última versión published (lifecycle) para los 3 artefactos', async () => {
    const { service, textCatalog, flowCatalog, promptCatalog, checkpoints } =
      makeService(4);

    const result = await service.getRuntimeConfig({});

    expect(result.textCatalogVersion).toBe(4);
    expect(result.flowVersion).toBe(4);
    expect(result.promptVersion).toBe(4);
    expect(checkpoints.findBySessionId).not.toHaveBeenCalled();
    expect(textCatalog.findByVersion).toHaveBeenCalledWith(4, null);
    expect(flowCatalog.findByVersion).toHaveBeenCalledWith(4);
    expect(promptCatalog.findByVersion).toHaveBeenCalledWith(4);
  });

  it('versión explícita de cada campo tiene prioridad sobre sessionId', async () => {
    const { service, checkpoints } = makeService(3);
    checkpoints.findBySessionId = jest
      .fn()
      .mockResolvedValue(baseCheckpoint()) as never;

    await service.getRuntimeConfig({
      sessionId: 'sess-1',
      textCatalogVersion: 9,
      flowVersion: 8,
      promptVersion: 7,
    });

    // Los 3 campos vinieron explícitos → nunca hace falta el checkpoint.
    expect(checkpoints.findBySessionId).not.toHaveBeenCalled();
  });

  it('con sessionId toma la versión fijada por el checkpoint del hilo (los 3 campos)', async () => {
    const { service, textCatalog, flowCatalog, promptCatalog, checkpoints } =
      makeService(5);
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(
      baseCheckpoint({
        textCatalogVersion: 2,
        flowVersion: 3,
        promptVersion: 1,
      }),
    );

    const result = await service.getRuntimeConfig({ sessionId: 'sess-1' });

    // La versión "actual" del sistema es 5, pero el hilo fijó otras — se sirven las del hilo.
    expect(result.textCatalogVersion).toBe(2);
    expect(result.flowVersion).toBe(3);
    expect(result.promptVersion).toBe(1);
    expect(textCatalog.findByVersion).toHaveBeenCalledWith(2, null);
    expect(flowCatalog.findByVersion).toHaveBeenCalledWith(3);
    expect(promptCatalog.findByVersion).toHaveBeenCalledWith(1);
    // El checkpoint se busca una sola vez aunque lo necesiten los 3 campos.
    expect(checkpoints.findBySessionId).toHaveBeenCalledTimes(1);
  });

  it('AC3: una publicación nueva (versión actual sube) no cambia lo que ve un hilo con checkpoint ya creado', async () => {
    const { service, textCatalog, checkpoints } = makeService(6);
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(
      baseCheckpoint({ textCatalogVersion: 2 }),
    );
    (textCatalog.findByVersion as jest.Mock).mockResolvedValue([
      textRow({ version: 2, content: 'texto viejo' }),
    ]);

    const result = await service.getRuntimeConfig({ sessionId: 'sess-viejo' });

    expect(result.textCatalogVersion).toBe(2);
    expect(textCatalog.findByVersion).toHaveBeenCalledWith(2, null);
    expect(result.textCatalog[0].content).toBe('texto viejo');
  });

  it('sessionId sin checkpoint → NOT_FOUND (sobre de error 16.8)', async () => {
    const { service, checkpoints } = makeService(3);
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(null);

    await expect(
      service.getRuntimeConfig({ sessionId: 'sess-inexistente' }),
    ).rejects.toBeInstanceOf(SimplificaDomainException);
    await expect(
      service.getRuntimeConfig({ sessionId: 'sess-inexistente' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('propaga el filtro de channel al repositorio de textos', async () => {
    const { service, textCatalog } = makeService(3);

    await service.getRuntimeConfig({ channel: 'whatsapp' });

    expect(textCatalog.findByVersion).toHaveBeenCalledWith(3, 'whatsapp');
  });

  it('propaga el error si no hay ninguna versión published para un artefacto (503 TEMPORARY_BACKEND_FAILURE)', async () => {
    const { service, lifecycle } = makeService();
    (lifecycle.resolveCurrentPublishedVersion as jest.Mock).mockRejectedValue(
      new SimplificaDomainException(
        'TEMPORARY_BACKEND_FAILURE',
        "No existe versión published para el artefacto 'flujo'",
        { artifactType: 'flujo' },
      ),
    );

    await expect(service.getRuntimeConfig({})).rejects.toMatchObject({
      code: 'TEMPORARY_BACKEND_FAILURE',
    });
  });
});
