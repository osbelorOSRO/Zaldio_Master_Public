import {
  MASTER_USUARIO_INCLUDE,
  MasterUsersRepository,
} from './master-users.repository';

function makeRepo() {
  const prisma = {
    $transaction: jest.fn(),
    usuarios: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
  } as any;

  return {
    repo: new MasterUsersRepository(prisma),
    prisma,
  };
}

describe('MasterUsersRepository', () => {
  it('runInTransaction delega a prisma.$transaction', async () => {
    const { repo, prisma } = makeRepo();
    const fn = jest.fn();
    prisma.$transaction.mockResolvedValue('ok');

    await repo.runInTransaction(fn as any);

    expect(prisma.$transaction).toHaveBeenCalledWith(fn);
  });

  it('findAllActivos filtra cancelado false con omit e include de master', async () => {
    const { repo, prisma } = makeRepo();
    prisma.usuarios.findMany.mockResolvedValue([]);

    await repo.findAllActivos();

    expect(prisma.usuarios.findMany).toHaveBeenCalledWith({
      where: { cancelado: false },
      omit: { token_2fa: true, mfa_new_secret: true },
      include: MASTER_USUARIO_INCLUDE,
    });
  });

  it('updateUsuario oculta credenciales sensibles y preserva include master', async () => {
    const { repo, prisma } = makeRepo();
    prisma.usuarios.update.mockResolvedValue({ id: 1 });

    await repo.updateUsuario(1, { nombre: 'Ana' });

    expect(prisma.usuarios.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { nombre: 'Ana' },
      omit: {
        password: true,
        token_2fa: true,
        reset_token: true,
        invitation_token: true,
        mfa_bypass_token: true,
        mfa_new_secret: true,
      },
      include: MASTER_USUARIO_INCLUDE,
    });
  });

  it('cancelarPreregistro limpia invitation y marca cancelado', async () => {
    const { repo, prisma } = makeRepo();
    prisma.usuarios.update.mockResolvedValue({ id: 6 });

    await repo.cancelarPreregistro(6);

    expect(prisma.usuarios.update).toHaveBeenCalledWith({
      where: { id: 6 },
      data: {
        cancelado: true,
        invitation_token: null,
        invitation_expires_at: null,
        invitation_attempts: 0,
      },
    });
  });
});
