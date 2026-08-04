import { StageTemplatesRepository } from './stage-templates.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new StageTemplatesRepository(prisma),
    prisma: prisma as any,
  };
}

describe('StageTemplatesRepository', () => {
  it('findAll con stage filtra por stage_actual; sin stage lista todo', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findAll('inicio');
    await repo.findAll();

    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('WHERE stage_actual = $1'),
      'inicio',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('ORDER BY id::bigint ASC'),
    );
  });

  it('insert aplica defaults operativos cuando el dto no trae flags opcionales', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ id: '1' }]);

    const result = await repo.insert({
      stage_actual: 'inicio',
      posibles_match: 'hola',
      nuevo_stage: 'oferta',
      tipo_respuesta: 'text',
    } as any);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,now(),now())',
      ),
      'inicio',
      null,
      'hola',
      false,
      false,
      null,
      'oferta',
      'text',
      true,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    );
    expect(result).toEqual({ id: '1' });
  });

  it('updateFields devuelve undefined cuando no hay cambios', async () => {
    const { repo } = makeRepo();

    await expect(repo.updateFields(5, {} as any)).resolves.toBeUndefined();
  });

  it('updateFields agrega updated_at y usa el ultimo indice para el id', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ id: '7' }]);

    await repo.updateFields(7, {
      nuevo_stage: 'cierre',
      activo: false,
    } as any);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'SET nuevo_stage = $1, activo = $2, updated_at = now()',
      ),
      'cierre',
      false,
      7,
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $3'),
      'cierre',
      false,
      7,
    );
  });
});
