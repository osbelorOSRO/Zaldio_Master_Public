import { UsersRepository, USUARIO_INCLUDE } from './users.repository';
import { PrismaService } from '../../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $transaction: jest.fn(),
    $queryRawUnsafe: jest.fn(),
    usuarios: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
  } as unknown as PrismaService;

  return {
    repo: new UsersRepository(prisma),
    prisma: prisma as any,
  };
}

describe('UsersRepository', () => {
  it('runInTransaction delega el callback a prisma.$transaction', async () => {
    const { repo, prisma } = makeRepo();
    const fn = jest.fn();
    prisma.$transaction.mockResolvedValue('ok');

    await repo.runInTransaction(fn as any);

    expect(prisma.$transaction).toHaveBeenCalledWith(fn);
  });

  it('findAllActivos filtra cancelado false y omite secretos conservando include', async () => {
    const { repo, prisma } = makeRepo();
    prisma.usuarios.findMany.mockResolvedValue([]);

    await repo.findAllActivos();

    expect(prisma.usuarios.findMany).toHaveBeenCalledWith({
      where: { cancelado: false },
      omit: { token_2fa: true, mfa_new_secret: true },
      include: USUARIO_INCLUDE,
    });
  });

  it('updateUsuario oculta credenciales sensibles y conserva include', async () => {
    const { repo, prisma } = makeRepo();
    prisma.usuarios.update.mockResolvedValue({ id: 7 });

    await repo.updateUsuario(7, { nombre: 'Juan' });

    expect(prisma.usuarios.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { nombre: 'Juan' },
      omit: {
        password: true,
        token_2fa: true,
        reset_token: true,
        invitation_token: true,
        mfa_bypass_token: true,
        mfa_new_secret: true,
      },
      include: USUARIO_INCLUDE,
    });
  });

  it('findPhoneAccess ordena por phone asc', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findPhoneAccess(9);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY phone ASC'),
      9,
    );
  });
});
