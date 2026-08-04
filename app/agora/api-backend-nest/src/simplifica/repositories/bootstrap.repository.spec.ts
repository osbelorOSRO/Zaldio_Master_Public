import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaBootstrapRepository } from './bootstrap.repository';

function makeRepo() {
  const prisma = {
    meta_inbox_contacts: { findUnique: jest.fn() },
  } as unknown as PrismaService;
  return {
    repo: new SimplificaBootstrapRepository(prisma),
    prisma: prisma as any,
  };
}

// 2026-08-01, "salida de N8N, datos de contacto y análisis de lead",
// Frente 3: findContactDisplayName alimenta el bootstrap de SIMPLIFICA para
// que el handler CREATE_HANDOFF (lado SIMPLIFICA) pueda clasificar `sex`
// vía LLM con el nombre real de contacto (sección 16.12).
describe('SimplificaBootstrapRepository.findContactDisplayName', () => {
  it('consulta por la clave compuesta actor_external_id + object_type', async () => {
    const { repo, prisma } = makeRepo();
    prisma.meta_inbox_contacts.findUnique.mockResolvedValue({
      display_name: 'Juan Pérez',
    });

    const result = await repo.findContactDisplayName('actor-1', 'WHATSAPP');

    expect(prisma.meta_inbox_contacts.findUnique).toHaveBeenCalledWith({
      where: {
        actor_external_id_object_type: {
          actor_external_id: 'actor-1',
          object_type: 'WHATSAPP',
        },
      },
      select: { display_name: true },
    });
    expect(result).toBe('Juan Pérez');
  });

  it('devuelve null si no hay contacto', async () => {
    const { repo, prisma } = makeRepo();
    prisma.meta_inbox_contacts.findUnique.mockResolvedValue(null);

    expect(await repo.findContactDisplayName('actor-1', 'WHATSAPP')).toBeNull();
  });

  it('devuelve null para el placeholder "Nuevo" — nunca se clasifica como si fuera un nombre real', async () => {
    const { repo, prisma } = makeRepo();
    prisma.meta_inbox_contacts.findUnique.mockResolvedValue({
      display_name: 'Nuevo',
    });

    expect(await repo.findContactDisplayName('actor-1', 'WHATSAPP')).toBeNull();
  });

  it('devuelve null si display_name está vacío', async () => {
    const { repo, prisma } = makeRepo();
    prisma.meta_inbox_contacts.findUnique.mockResolvedValue({
      display_name: '',
    });

    expect(await repo.findContactDisplayName('actor-1', 'WHATSAPP')).toBeNull();
  });
});
