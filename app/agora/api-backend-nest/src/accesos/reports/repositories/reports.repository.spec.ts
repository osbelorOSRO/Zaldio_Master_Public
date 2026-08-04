import { ReportsRepository } from './reports.repository';
import { PrismaService } from '../../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    thread_events: {
      findMany: jest.fn(),
    },
    threads: {
      findMany: jest.fn(),
    },
    meta_inbox_contacts: {
      findMany: jest.fn(),
    },
    precios_planes: {
      findMany: jest.fn(),
    },
  } as unknown as PrismaService;

  return {
    repo: new ReportsRepository(prisma),
    prisma: prisma as any,
  };
}

describe('ReportsRepository', () => {
  it('findThreadEvents ordena desc y limita a 5000', async () => {
    const { repo, prisma } = makeRepo();
    prisma.thread_events.findMany.mockResolvedValue([]);
    const where = { event_type: 'X' } as any;

    await repo.findThreadEvents(where);

    expect(prisma.thread_events.findMany).toHaveBeenCalledWith({
      where,
      orderBy: { occurred_at: 'desc' },
      take: 5000,
    });
  });

  it('findThreadsBySessionIds devuelve [] sin tocar prisma cuando sessionIds viene vacio', async () => {
    const { repo, prisma } = makeRepo();

    await expect(repo.findThreadsBySessionIds([])).resolves.toEqual([]);
    expect(prisma.threads.findMany).not.toHaveBeenCalled();
  });

  it('findPreciosPlanes arma where dinámico con contains insensitive para nombre', async () => {
    const { repo, prisma } = makeRepo();
    prisma.precios_planes.findMany.mockResolvedValue([]);

    await repo.findPreciosPlanes({
      codigo: 'P1',
      tipo: 'movil',
      nombre: 'plan',
    });

    expect(prisma.precios_planes.findMany).toHaveBeenCalledWith({
      where: {
        codigo: 'P1',
        tipo: 'movil',
        nombre: { contains: 'plan', mode: 'insensitive' },
      },
      orderBy: { codigo: 'asc' },
    });
  });

  it('findContactsForReport arma rango y filtros opcionales', async () => {
    const { repo, prisma } = makeRepo();
    prisma.meta_inbox_contacts.findMany.mockResolvedValue([]);
    const desde = new Date('2026-07-01T00:00:00.000Z');
    const hasta = new Date('2026-07-31T00:00:00.000Z');

    await repo.findContactsForReport({
      desde,
      hasta,
      rut: '1-9',
      fono: '+569',
      objectType: 'WHATSAPP',
      nombre: 'juan',
    });

    expect(prisma.meta_inbox_contacts.findMany).toHaveBeenCalledWith({
      where: {
        created_at: { gte: desde, lte: hasta },
        rut: '1-9',
        phone: '+569',
        object_type: 'WHATSAPP',
        display_name: { contains: 'juan', mode: 'insensitive' },
      },
      orderBy: { created_at: 'desc' },
    });
  });

  it('findAnalisisVentasRaw conserva timezone fija y LIMIT 5000', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findAnalisisVentasRaw('WHERE lsa.result = $1', ['GANADO']);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("AT TIME ZONE 'America/Santiago'"),
      'GANADO',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT 5000'),
      'GANADO',
    );
  });
});
