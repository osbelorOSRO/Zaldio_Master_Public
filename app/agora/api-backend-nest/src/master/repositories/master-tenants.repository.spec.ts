import { MasterTenantsRepository } from './master-tenants.repository';

function makeRepo() {
  const db = {
    query: jest.fn(),
  } as any;

  return {
    repo: new MasterTenantsRepository(db),
    db,
  };
}

describe('MasterTenantsRepository', () => {
  it('findAllOrderedByCreatedAt usa el select base con orden descendente', async () => {
    const { repo, db } = makeRepo();
    db.query.mockResolvedValue({ rows: [] });

    await repo.findAllOrderedByCreatedAt();

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('LEFT JOIN tenant_runtime tr'),
    );
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY t.created_at DESC'),
    );
  });

  it('updateTenant no ejecuta query cuando fields está vacío', async () => {
    const { repo, db } = makeRepo();

    await repo.updateTenant('tenant-1', {});

    expect(db.query).not.toHaveBeenCalled();
  });

  it('updateTenant arma SET dinámico y deja el id como último parámetro', async () => {
    const { repo, db } = makeRepo();
    db.query.mockResolvedValue({ rows: [] });

    await repo.updateTenant('tenant-2', {
      name: 'Nuevo',
      subdomain: 'nuevo',
      backend_url: 'https://api',
    });

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining(
        'SET name = $1, subdomain = $2, backend_url = $3, updated_at = NOW()',
      ),
      ['Nuevo', 'nuevo', 'https://api', 'tenant-2'],
    );
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $4'),
      ['Nuevo', 'nuevo', 'https://api', 'tenant-2'],
    );
  });

  it('upsertRuntime conserva valores existentes con COALESCE en ON CONFLICT', async () => {
    const { repo, db } = makeRepo();
    db.query.mockResolvedValue({ rows: [] });

    await repo.upsertRuntime('tenant-3', {
      frontendPublicUrl: 'https://front',
      websocketPublicUrl: null,
      waPublicUrl: 'https://wa',
    });

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (tenant_id)'),
      ['tenant-3', 'https://front', null, 'https://wa'],
    );
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining(
        'frontend_public_url = COALESCE(EXCLUDED.frontend_public_url, tenant_runtime.frontend_public_url)',
      ),
      ['tenant-3', 'https://front', null, 'https://wa'],
    );
  });

  it('releasePhoneSession limpia session_id salvo en el tenant+phone excluido', async () => {
    const { repo, db } = makeRepo();
    db.query.mockResolvedValue({ rows: [] });

    await repo.releasePhoneSession('sess-9', 'tenant-9', '+569');

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('AND NOT (tenant_id = $2 AND phone_e164 = $3)'),
      ['sess-9', 'tenant-9', '+569'],
    );
  });
});
