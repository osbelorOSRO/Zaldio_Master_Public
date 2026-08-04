import { MasterAuthBootstrapRepository } from './master-auth-bootstrap.repository';

function makeRepo() {
  const db = {
    query: jest.fn(),
  } as any;

  return {
    repo: new MasterAuthBootstrapRepository(db),
    db,
  };
}

describe('MasterAuthBootstrapRepository', () => {
  it('findPermissionIdByName devuelve undefined cuando no hay filas', async () => {
    const { repo, db } = makeRepo();
    db.query.mockResolvedValue({ rows: [] });

    await expect(repo.findPermissionIdByName('perm')).resolves.toBeUndefined();
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('FROM permiso'),
      ['perm'],
    );
  });

  it('upsertRolePermission inserta solo si no existe el vínculo', async () => {
    const { repo, db } = makeRepo();
    db.query.mockResolvedValue({ rows: [] });

    await repo.upsertRolePermission(3, 9);

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE NOT EXISTS'),
      [3, 9],
    );
  });

  it('deleteOrphanPermissions borra solo permisos no vigentes y sin uso', async () => {
    const { repo, db } = makeRepo();
    db.query.mockResolvedValue({ rows: [] });

    await repo.deleteOrphanPermissions(['a', 'b']);

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('id NOT IN (SELECT permiso_id FROM rol_permiso)'),
      [['a', 'b']],
    );
  });

  it('insertSuperadminUser inserta con defaults protegidos y tokens vacíos', async () => {
    const { repo, db } = makeRepo();
    const expiresAt = new Date('2026-07-22T00:00:00.000Z');
    db.query.mockResolvedValue({ rows: [] });

    await repo.insertSuperadminUser({
      username: 'root',
      roleId: 5,
      invitationHash: 'hash-1',
      invitationExpiresAt: expiresAt,
    });

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining(
        "VALUES (\n          $1, '', '', $2, '', '', '', '', '', $3, $4, 0, 0, false, false, true, NOW(), NOW()",
      ),
      ['root', 5, 'hash-1', expiresAt],
    );
  });

  it('reinviteUser reactiva el usuario y resetea bloqueos/intentos', async () => {
    const { repo, db } = makeRepo();
    const expiresAt = new Date('2026-07-23T00:00:00.000Z');
    db.query.mockResolvedValue({ rows: [] });

    await repo.reinviteUser({
      id: 7,
      roleId: 8,
      invitationHash: 'hash-2',
      invitationExpiresAt: expiresAt,
    });

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('bloqueado = false'),
      [7, 8, 'hash-2', expiresAt],
    );
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('cancelado = false'),
      [7, 8, 'hash-2', expiresAt],
    );
  });
});
