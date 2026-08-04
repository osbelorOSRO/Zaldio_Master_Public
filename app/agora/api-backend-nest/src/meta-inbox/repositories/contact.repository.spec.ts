import { ContactRepository } from './contact.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new ContactRepository(prisma),
    prisma: prisma as any,
  };
}

describe('ContactRepository', () => {
  it('listContacts compone filtros opcionales y pagina con LIMIT/OFFSET embebidos', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.listContacts({
      hasObjectType: true,
      objectType: 'WHATSAPP',
      hasSearch: true,
      search: 'juan',
      limit: 25,
      offset: 50,
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'WHERE ($1::boolean = false OR c.object_type = $2)',
      ),
      true,
      'WHATSAPP',
      true,
      'juan',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT 25'),
      true,
      'WHATSAPP',
      true,
      'juan',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('OFFSET 50'),
      true,
      'WHATSAPP',
      true,
      'juan',
    );
  });

  it('upsertWhatsappContact fija object_type WHATSAPP y mergea metadata jsonb', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.upsertWhatsappContact({
      actorExternalId: 'actor-1',
      displayName: 'Juan',
      phone: '+56912345678',
      firstName: 'Juan',
      lastName: 'Perez',
      rut: null,
      address: null,
      email: null,
      notes: null,
      city: null,
      region: null,
      metadataJson: '{"wa":{"source":"ad"}}',
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`'WHATSAPP'`),
      'actor-1',
      'Juan',
      '+56912345678',
      'Juan',
      'Perez',
      null,
      null,
      null,
      null,
      null,
      null,
      '{"wa":{"source":"ad"}}',
    );
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'metadata = meta_inbox_contacts.metadata || EXCLUDED.metadata',
      ),
      'actor-1',
      'Juan',
      '+56912345678',
      'Juan',
      'Perez',
      null,
      null,
      null,
      null,
      null,
      null,
      '{"wa":{"source":"ad"}}',
    );
  });

  it('upsertContactFields usa Nuevo como fallback y resuelve conflicto por actor+objectType', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.upsertContactFields({
      actorExternalId: 'actor-2',
      objectType: 'FACEBOOK',
      displayName: null,
      firstName: null,
      lastName: null,
      phone: null,
      rut: null,
      address: null,
      email: null,
      notes: null,
      city: null,
      region: null,
      comuna: null,
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`COALESCE(NULLIF($3,''), 'Nuevo')`),
      'actor-2',
      'FACEBOOK',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    );
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (actor_external_id, object_type)'),
      'actor-2',
      'FACEBOOK',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    );
  });

  // Frente 2 de "salida de N8N, datos de contacto y análisis de lead"
  // (2026-08-01): el RUT es el gate único — la propia SQL, no una lectura
  // previa, es quien decide si toca algo.
  describe('applySubscriberInfoIfRutMissing', () => {
    it('el UPDATE del ON CONFLICT queda condicionado a rut IS NULL', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$executeRawUnsafe.mockResolvedValue(1);

      await repo.applySubscriberInfoIfRutMissing({
        actorExternalId: 'actor-3',
        objectType: 'WHATSAPP',
        displayName: 'Juan Pérez',
        firstName: 'Juan',
        lastName: 'Pérez',
        rut: '12345678-9',
        address: 'Av. Siempre Viva 123',
        comuna: 'Providencia',
        region: 'Metropolitana',
        email: 'juan@example.com',
        note: 'RUT evaluado',
      });

      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('WHERE meta_inbox_contacts.rut IS NULL'),
        'actor-3',
        'WHATSAPP',
        'Juan Pérez',
        'Juan',
        'Pérez',
        '12345678-9',
        'Av. Siempre Viva 123',
        'Providencia',
        'Metropolitana',
        'juan@example.com',
        'RUT evaluado',
      );
    });

    it('rut se sobreescribe directo (nunca COALESCE) — solo se llega acá cuando ya se sabe que estaba vacío', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$executeRawUnsafe.mockResolvedValue(1);

      await repo.applySubscriberInfoIfRutMissing({
        actorExternalId: 'actor-3',
        objectType: 'WHATSAPP',
        displayName: null,
        firstName: null,
        lastName: null,
        rut: '12345678-9',
        address: null,
        comuna: null,
        region: null,
        email: null,
        note: 'RUT y líneas evaluadas',
      });

      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('rut = EXCLUDED.rut'),
        'actor-3',
        'WHATSAPP',
        null,
        null,
        null,
        '12345678-9',
        null,
        null,
        null,
        null,
        'RUT y líneas evaluadas',
      );
    });

    it('las notas se acumulan con salto de línea en vez de reemplazarse', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$executeRawUnsafe.mockResolvedValue(1);

      await repo.applySubscriberInfoIfRutMissing({
        actorExternalId: 'actor-3',
        objectType: 'WHATSAPP',
        displayName: null,
        firstName: null,
        lastName: null,
        rut: '12345678-9',
        address: null,
        comuna: null,
        region: null,
        email: null,
        note: 'RUT evaluado',
      });

      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining(
          "meta_inbox_contacts.notes || E'\\n' || EXCLUDED.notes",
        ),
        'actor-3',
        'WHATSAPP',
        null,
        null,
        null,
        '12345678-9',
        null,
        null,
        null,
        null,
        'RUT evaluado',
      );
    });
  });
});
