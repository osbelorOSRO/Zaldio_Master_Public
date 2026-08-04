import { NotFoundException } from '@nestjs/common';
import { LeadSalesAnalysisService } from './lead-sales-analysis.service';
import {
  LeadSalesAnalysisRepository,
  SalesAnalysisRow,
} from '../repositories/lead-sales-analysis.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeService() {
  const repo = {
    patchFromSimplifica: jest.fn(),
    findContactInfoBySession: jest.fn(),
  } as unknown as jest.Mocked<LeadSalesAnalysisRepository>;
  const service = new LeadSalesAnalysisService(repo);
  return { service, repo };
}

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;
  return {
    repo: new LeadSalesAnalysisRepository(prisma),
    prisma: prisma as any,
  };
}

describe('LeadSalesAnalysisService.patchForSimplifica (TASK-030)', () => {
  it('reenvía result al repo (capacidad exclusiva de SIMPLIFICA)', async () => {
    const { service, repo } = makeService();
    (repo.patchFromSimplifica as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      result: 'GANADO',
    } as SalesAnalysisRow);

    await service.patchForSimplifica('sess-1', {
      customerType: 'nuevo',
      result: 'GANADO',
    });

    expect(repo.patchFromSimplifica).toHaveBeenCalledWith(
      'sess-1',
      expect.objectContaining({ result: 'GANADO', customerType: 'nuevo' }),
    );
  });

  it('NO infiere age_range desde el RUT (no consulta el contacto)', async () => {
    const { service, repo } = makeService();
    (repo.patchFromSimplifica as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
    } as SalesAnalysisRow);

    await service.patchForSimplifica('sess-1', { result: 'PERDIDO' });

    // El lookup de age_range/sex vive en el handler CREATE_HANDOFF (lado SIMPLIFICA),
    // no en este endpoint: nunca se consulta el contacto para inferir el rango.
    expect(repo.findContactInfoBySession).not.toHaveBeenCalled();
    expect(repo.patchFromSimplifica).toHaveBeenCalledWith(
      'sess-1',
      expect.objectContaining({ ageRange: null }),
    );
  });

  it('pasa un age_range explícito tal cual (sin tocar NO_DEFINIDO)', async () => {
    const { service, repo } = makeService();
    (repo.patchFromSimplifica as jest.Mock).mockResolvedValue(
      {} as SalesAnalysisRow,
    );

    await service.patchForSimplifica('sess-1', { ageRange: 'RANGO_25_34' });
    expect(repo.patchFromSimplifica).toHaveBeenCalledWith(
      'sess-1',
      expect.objectContaining({ ageRange: 'RANGO_25_34' }),
    );

    (repo.patchFromSimplifica as jest.Mock).mockClear();
    await service.patchForSimplifica('sess-2', { ageRange: 'NO_DEFINIDO' });
    expect(repo.patchFromSimplifica).toHaveBeenCalledWith(
      'sess-2',
      expect.objectContaining({ ageRange: null }),
    );
  });

  it('lanza NotFound cuando el análisis no existe', async () => {
    const { service, repo } = makeService();
    (repo.patchFromSimplifica as jest.Mock).mockResolvedValue(null);

    await expect(
      service.patchForSimplifica('sess-x', { result: 'GANADO' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('LeadSalesAnalysisRepository.patchFromSimplifica (TASK-030)', () => {
  it('el UPDATE incluye la columna result y pasa el valor como último parámetro', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ sessionId: 'sess-1' }]);

    await repo.patchFromSimplifica('sess-1', {
      ageRange: null,
      result: 'GANADO',
    });

    const [sql, ...params] = prisma.$queryRawUnsafe.mock.calls[0];
    expect(sql).toContain('result            = CASE WHEN $9::text IS NOT NULL');
    expect(sql).toContain('$9::lead_result');
    expect(params[0]).toBe('sess-1');
    expect(params[params.length - 1]).toBe('GANADO');
  });

  it('result null deja la columna intacta (no lo escribe)', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ sessionId: 'sess-1' }]);

    await repo.patchFromSimplifica('sess-1', { ageRange: null });

    const params = prisma.$queryRawUnsafe.mock.calls[0].slice(1);
    expect(params[params.length - 1]).toBeNull();
  });

  // Regresión: la ruta N8N sigue SIN poder tocar result (su SQL no lo menciona).
  it('regresión: patchFromN8n NO escribe la columna result', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ sessionId: 'sess-1' }]);

    await repo.patchFromN8n('sess-1', { ageRange: null });

    const [sql] = prisma.$queryRawUnsafe.mock.calls[0];
    // No hay asignación de result en el SET (el cast ::lead_result solo aparece
    // en la escritura de result, que N8N no realiza; 'result' sí figura en
    // RETURNING como columna devuelta, por eso se afina la aserción al cast).
    expect(sql).not.toContain('::lead_result');
    expect(sql).not.toContain('$9');
  });
});
