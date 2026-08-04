import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaSlotsRepository } from './slots.repository';

function makeRepository() {
  const prisma = {
    $queryRawUnsafe: jest.fn().mockResolvedValue([
      {
        slotId: 'slot-1',
        sessionId: 'session-1',
        slotType: 'rut',
        rawValue: '7495118-k',
        normalizedValue: '7495118-K',
        fingerprint: 'fingerprint-1',
        correctionCount: 0,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]),
  } as unknown as PrismaService;

  return {
    prisma,
    repository: new SimplificaSlotsRepository(prisma),
  };
}

describe('SimplificaSlotsRepository', () => {
  it('usa upsert por slot vigente para slots escalares', async () => {
    const { repository, prisma } = makeRepository();

    await repository.upsert({
      sessionId: 'session-1',
      slotType: 'rut',
      rawValue: '7495118-k',
      normalizedValue: '7495118-K',
      fingerprint: 'fingerprint-1',
      wasCorrection: false,
    });

    const sql = (prisma.$queryRawUnsafe as jest.Mock).mock.calls[0][0];
    expect(sql).toContain(
      "ON CONFLICT (session_id, slot_type) WHERE slot_type <> 'telefono'",
    );
  });

  it('usa upsert idempotente por fingerprint para teléfonos multilínea', async () => {
    const { repository, prisma } = makeRepository();

    await repository.upsert({
      sessionId: 'session-1',
      slotType: 'telefono',
      rawValue: '+56911111111',
      normalizedValue: '+56911111111',
      fingerprint: 'fingerprint-phone-1',
      wasCorrection: false,
    });

    const sql = (prisma.$queryRawUnsafe as jest.Mock).mock.calls[0][0];
    expect(sql).toContain('ON CONFLICT (session_id, slot_type, fingerprint)');
  });
});
