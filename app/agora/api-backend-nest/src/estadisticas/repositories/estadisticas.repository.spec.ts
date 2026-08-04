import {
  EstadisticasRepository,
  type SanitizedFilters,
} from './estadisticas.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new EstadisticasRepository(prisma),
    prisma: prisma as any,
  };
}

const from = new Date('2026-07-01T00:00:00.000Z');
const to = new Date('2026-07-31T00:00:00.000Z');

type RawQueryCall = [string, ...unknown[]];
type OptionalStatsFilters = Pick<
  SanitizedFilters,
  'canal' | 'sex' | 'ageRange'
>;
type RepoInvoker = (
  repo: EstadisticasRepository,
  filters: SanitizedFilters,
) => Promise<unknown>;

function getRawCalls(prisma: any): RawQueryCall[] {
  return prisma.$queryRawUnsafe.mock.calls as RawQueryCall[];
}

function getPlaceholderNumbers(sql: string): number[] {
  return Array.from(sql.matchAll(/\$(\d+)/g), (match) => Number(match[1]));
}

function expectPlaceholdersToBeContinuous(sql: string, args: unknown[]): void {
  const placeholders = getPlaceholderNumbers(sql);
  const unique = [...new Set(placeholders)].sort((a, b) => a - b);
  const max = unique.length > 0 ? unique[unique.length - 1] : 0;

  expect(max).toBe(args.length);
  expect(unique).toEqual(Array.from({ length: max }, (_, idx) => idx + 1));
}

function expectAliasesToHaveJoins(sql: string): void {
  const aliases = [
    { alias: 'lsa', table: 'lead_sales_analysis' },
    { alias: 'lsa_all', table: 'lead_sales_analysis' },
    { alias: 'lsa_bought', table: 'lead_sales_analysis' },
    { alias: 'lt', table: 'lead_trazabilidad' },
    { alias: 'lt_all', table: 'lead_trazabilidad' },
    { alias: 'lt_bought', table: 'lead_trazabilidad' },
  ];

  for (const { alias, table } of aliases) {
    if (new RegExp(`\\b${alias}\\.`).test(sql)) {
      expect(sql).toContain(`${table} ${alias}`);
    }
  }
}

function expectAllRawCallsSafe(prisma: any): void {
  for (const [sql, ...args] of getRawCalls(prisma)) {
    expectPlaceholdersToBeContinuous(sql, args);
    expectAliasesToHaveJoins(sql);
  }
}

function expectedVentasQueryArgs(filters: OptionalStatsFilters): unknown[] {
  const args: unknown[] = [from, to];
  if (filters.sex) args.push(filters.sex);
  if (filters.ageRange) args.push(filters.ageRange);
  if (filters.canal) args.push(filters.canal);
  return args;
}

describe('EstadisticasRepository', () => {
  it('findCanales filtra por rango y ordena por canal', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findCanales(from, to);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('WHERE t.created_at BETWEEN $1 AND $2'),
      from,
      to,
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY lt.canal'),
      from,
      to,
    );
    expectAllRawCallsSafe(prisma);
  });

  it('findFunnelRaw agrega joins y params opcionales cuando hay sex, ageRange y canal', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await repo.findFunnelRaw({
      from,
      to,
      sex: 'F',
      ageRange: '25-34',
      canal: 'meta',
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'LEFT JOIN lead_sales_analysis lsa ON lsa.session_id = t.session_id',
      ),
      from,
      to,
      'F',
      '25-34',
      'meta',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'JOIN lead_trazabilidad lt ON lt.session_id = t.session_id',
      ),
      from,
      to,
      'F',
      '25-34',
      'meta',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'WHERE t.created_at BETWEEN $1 AND $2 AND lsa.sex = $3 AND lsa.age_range = $4 AND lt.canal = $5',
      ),
      from,
      to,
      'F',
      '25-34',
      'meta',
    );
    expectAllRawCallsSafe(prisma);
  });

  it('findLeadsRaw evita join de canal cuando no viene canal y usa params solo para sex/ageRange', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await repo.findLeadsRaw({
      from,
      to,
      sex: 'M',
      ageRange: '35-44',
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.not.stringContaining(
        'JOIN lead_trazabilidad lt ON lt.session_id = lsa.session_id',
      ),
      from,
      to,
      'M',
      '35-44',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('lsa.sex = $3'),
      from,
      to,
      'M',
      '35-44',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('lsa.age_range = $4'),
      from,
      to,
      'M',
      '35-44',
    );
    expectAllRawCallsSafe(prisma);
  });

  it('findVentasRaw agrega filtros de actor por canal y joins opcionales', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await repo.findVentasRaw({
      from,
      to,
      canal: 'meta',
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'LEFT JOIN lead_trazabilidad lt ON lt.session_id = sr.session_id',
      ),
      from,
      to,
      'meta',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining(
        'LEFT JOIN lead_trazabilidad lt_all ON lt_all.session_id = t_all.session_id',
      ),
      from,
      to,
      'meta',
      'meta',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('AND lt_all.canal = $3'),
      from,
      to,
      'meta',
      'meta',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('AND lt_bought.canal = $4'),
      from,
      to,
      'meta',
      'meta',
    );
    expectAllRawCallsSafe(prisma);
  });

  it.each<[string, OptionalStatsFilters]>([
    ['sin filtros opcionales', {}],
    ['solo canal', { canal: 'MARKETPLACE' }],
    ['solo sex', { sex: 'MASCULINO' }],
    ['solo ageRange', { ageRange: 'RANGO_35_44' }],
    ['sex + canal', { sex: 'MASCULINO', canal: 'MARKETPLACE' }],
    ['ageRange + canal', { ageRange: 'RANGO_35_44', canal: 'MARKETPLACE' }],
    ['sex + ageRange', { sex: 'MASCULINO', ageRange: 'RANGO_35_44' }],
    [
      'sex + ageRange + canal',
      {
        sex: 'MASCULINO',
        ageRange: 'RANGO_35_44',
        canal: 'MARKETPLACE',
      },
    ],
  ])(
    'findVentasRaw mantiene placeholders continuos con %s',
    async (_name, filters) => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValue([]);

      await repo.findVentasRaw({ from, to, ...filters });

      const calls = getRawCalls(prisma);
      const expectedArgs = expectedVentasQueryArgs(filters);
      const expectedActorsArgs = [
        from,
        to,
        ...expectedArgs.slice(2),
        ...expectedArgs.slice(2),
      ];

      expect(calls).toHaveLength(3);
      expect(calls[0].slice(1)).toEqual(expectedArgs);
      expect(calls[1].slice(1)).toEqual(expectedArgs);
      expect(calls[2].slice(1)).toEqual(expectedActorsArgs);
      expectAllRawCallsSafe(prisma);

      const [rowsSql, totalsSql, actorsSql] = calls.map(([sql]) => sql);
      if (!filters.sex && !filters.ageRange) {
        expect(rowsSql).not.toContain('lead_sales_analysis');
        expect(totalsSql).not.toContain('lead_sales_analysis');
        expect(actorsSql).not.toContain('lead_sales_analysis');
      }
      if (!filters.canal) {
        expect(rowsSql).not.toContain('lead_trazabilidad lt ');
        expect(totalsSql).not.toContain('lead_trazabilidad lt ');
        expect(actorsSql).not.toContain('lead_trazabilidad');
      }
    },
  );

  it('reproduce ventas con canal + sex sin placeholders huérfanos', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findVentasRaw({
      from,
      to,
      canal: 'MARKETPLACE',
      sex: 'MASCULINO',
    });

    expectAllRawCallsSafe(prisma);
    for (const [sql, ...args] of getRawCalls(prisma))
      expectPlaceholdersToBeContinuous(sql, args);
  });

  it('reproduce ventas con canal + ageRange sin placeholders huérfanos', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findVentasRaw({
      from,
      to,
      canal: 'MARKETPLACE',
      ageRange: 'RANGO_35_44',
    });

    expectAllRawCallsSafe(prisma);
  });

  it.each<[string, RepoInvoker]>([
    [
      'findFunnelRaw',
      (repo: EstadisticasRepository, filters: SanitizedFilters) =>
        repo.findFunnelRaw(filters),
    ],
    [
      'findLeadsRaw',
      (repo: EstadisticasRepository, filters: SanitizedFilters) =>
        repo.findLeadsRaw(filters),
    ],
    [
      'findVentasRaw',
      (repo: EstadisticasRepository, filters: SanitizedFilters) =>
        repo.findVentasRaw(filters),
    ],
    [
      'findSemanalRaw',
      (repo: EstadisticasRepository, filters: SanitizedFilters) =>
        repo.findSemanalRaw(filters),
    ],
    [
      'findAnunciosRaw',
      (repo: EstadisticasRepository, filters: SanitizedFilters) =>
        repo.findAnunciosRaw(filters),
    ],
    [
      'findAgentesRaw',
      (repo: EstadisticasRepository, filters: SanitizedFilters) =>
        repo.findAgentesRaw(filters),
    ],
  ])(
    '%s no genera placeholders huérfanos en combinaciones dinámicas',
    async (_method, invoke) => {
      const cases: OptionalStatsFilters[] = [
        {},
        { canal: 'MARKETPLACE' },
        { sex: 'MASCULINO' },
        { ageRange: 'RANGO_35_44' },
        { sex: 'MASCULINO', canal: 'MARKETPLACE' },
        { ageRange: 'RANGO_35_44', canal: 'MARKETPLACE' },
        { sex: 'MASCULINO', ageRange: 'RANGO_35_44' },
        {
          sex: 'MASCULINO',
          ageRange: 'RANGO_35_44',
          canal: 'MARKETPLACE',
        },
      ];

      for (const filters of cases) {
        const { repo, prisma } = makeRepo();
        prisma.$queryRawUnsafe.mockResolvedValue([]);

        await invoke(repo, { from, to, ...filters });

        expectAllRawCallsSafe(prisma);
      }
    },
  );

  it('findAvailabilityRaw consulta respuestas Simplifica y PRECHECK_PING por separado', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    await repo.findAvailabilityRaw(from, to);

    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("te.event_type = 'MESSAGE_INCOMING'"),
      from,
      to,
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("te.event_type = 'MESSAGE_OUTGOING'"),
      from,
      to,
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("WHERE event_type = 'PRECHECK_PING'"),
      from,
      to,
    );
    expectAllRawCallsSafe(prisma);
  });
});
