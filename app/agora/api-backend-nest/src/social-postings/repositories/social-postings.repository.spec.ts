import { SocialPostingsRepository } from './social-postings.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new SocialPostingsRepository(prisma),
    prisma: prisma as any,
  };
}

describe('SocialPostingsRepository', () => {
  it('findCalendario filtra rango semiabierto y excluye borrados', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    const desde = new Date('2026-07-01T00:00:00.000Z');
    const hasta = new Date('2026-08-01T00:00:00.000Z');

    await repo.findCalendario(desde, hasta);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('WHERE fecha >= $1 AND fecha < $2'),
      desde,
      hasta,
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('deleted_at IS NULL'),
      desde,
      hasta,
    );
  });

  it('insert aplica defaults de estado y red_social cuando no vienen en dto', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ id: 1 }]);

    const result = await repo.insert(
      {
        fecha: new Date('2026-07-10T00:00:00.000Z'),
        caption: undefined,
        url_imagen: undefined,
        imagen_id: undefined,
        estado: undefined,
        red_social: undefined,
        id_red_social: undefined,
      } as any,
      '2026-07-10T12:00:00.000Z',
    );

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)'),
      expect.any(Date),
      null,
      null,
      null,
      'pendiente',
      'FANPAGE',
      null,
      '2026-07-10T12:00:00.000Z',
    );
    expect(result).toEqual({ id: 1 });
  });

  it('updateFields usa el indice final de values como id y devuelve undefined sin filas', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    const result = await repo.updateFields(
      5,
      ['estado = $1', 'updated_at = NOW()'],
      ['ok', 5],
    );

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $2 AND deleted_at IS NULL'),
      'ok',
      5,
    );
    expect(result).toBeUndefined();
  });

  it('registrarResultado serializa raw a JSON y acepta id_post null', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.registrarResultado(7, {
      estado: 'error',
      id_post: null,
      raw: { code: 'E1' },
    } as any);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('raw = $3'),
      'error',
      null,
      JSON.stringify({ code: 'E1' }),
      7,
    );
  });
});
