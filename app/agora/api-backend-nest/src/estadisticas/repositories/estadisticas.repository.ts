import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

export type SanitizedFilters = {
  from: Date;
  to: Date;
  canal?: string;
  sex?: string;
  ageRange?: string;
};

@Injectable()
export class EstadisticasRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildOptionalFilters(
    params: unknown[],
    f: SanitizedFilters,
    aliases: { lsa: string; lt: string },
  ): string {
    const conds: string[] = [];
    if (f.sex) conds.push(`${aliases.lsa}.sex = $${params.push(f.sex)}`);
    if (f.ageRange) {
      conds.push(`${aliases.lsa}.age_range = $${params.push(f.ageRange)}`);
    }
    if (f.canal) conds.push(`${aliases.lt}.canal = $${params.push(f.canal)}`);
    return conds.map((c) => `AND ${c}`).join(' ');
  }

  private buildLeadSalesAnalysisJoin(
    f: SanitizedFilters,
    alias: string,
    sessionExpression: string,
  ): string {
    return f.sex || f.ageRange
      ? `LEFT JOIN lead_sales_analysis ${alias} ON ${alias}.session_id = ${sessionExpression}`
      : '';
  }

  private buildLeadTrazabilidadJoin(
    f: SanitizedFilters,
    alias: string,
    sessionExpression: string,
  ): string {
    return f.canal
      ? `LEFT JOIN lead_trazabilidad ${alias} ON ${alias}.session_id = ${sessionExpression}`
      : '';
  }

  findCanales(from: Date, to: Date): Promise<{ canal: string }[]> {
    return this.prisma.$queryRawUnsafe<{ canal: string }[]>(
      `
      SELECT DISTINCT lt.canal
      FROM threads t
      JOIN lead_trazabilidad lt ON lt.session_id = t.session_id
      WHERE t.created_at BETWEEN $1 AND $2
      ORDER BY lt.canal
    `,
      from,
      to,
    );
  }

  async findFunnelRaw(f: SanitizedFilters) {
    const params: unknown[] = [f.from, f.to];
    const conds: string[] = [`t.created_at BETWEEN $1 AND $2`];
    if (f.sex) conds.push(`lsa.sex = $${params.push(f.sex)}`);
    if (f.ageRange) conds.push(`lsa.age_range = $${params.push(f.ageRange)}`);
    if (f.canal) conds.push(`lt.canal = $${params.push(f.canal)}`);
    const where = conds.join(' AND ');

    const needsLsa = !!(f.sex || f.ageRange);
    const lsaJoin = needsLsa
      ? `LEFT JOIN lead_sales_analysis lsa ON lsa.session_id = t.session_id`
      : '';
    const canalJoin = f.canal
      ? `JOIN lead_trazabilidad lt ON lt.session_id = t.session_id`
      : '';

    const [funnelRows, availRows, waitRows] = await Promise.all([
      this.prisma.$queryRawUnsafe<any[]>(
        `
        WITH base AS (
          SELECT t.session_id, t.attention_mode
          FROM threads t
          ${lsaJoin}
          ${canalJoin}
          WHERE ${where}
        ),
        responded AS (
          SELECT DISTINCT te.session_id
          FROM thread_events te
          JOIN base b ON b.session_id = te.session_id
          WHERE te.event_type = 'MESSAGE_INCOMING'
        ),
        reached_human AS (
          SELECT DISTINCT session_id FROM base WHERE attention_mode = 'HUMAN'
        ),
        won AS (
          SELECT DISTINCT sr.session_id
          FROM sales_record sr
          JOIN base b ON b.session_id = sr.session_id
          WHERE sr.deleted_at IS NULL
        )
        SELECT
          COUNT(DISTINCT base.session_id)::int          AS total_threads,
          COUNT(DISTINCT responded.session_id)::int     AS responded,
          COUNT(DISTINCT reached_human.session_id)::int AS reached_human,
          COUNT(DISTINCT won.session_id)::int           AS won
        FROM base
        LEFT JOIN responded     ON responded.session_id     = base.session_id
        LEFT JOIN reached_human ON reached_human.session_id = base.session_id
        LEFT JOIN won           ON won.session_id           = base.session_id
      `,
        ...params,
      ),

      this.prisma.$queryRawUnsafe<any[]>(
        `
        WITH
        simplifica_attempts AS (
          SELECT te.session_id, MIN(te.occurred_at) AS first_incoming_at
          FROM thread_events te
          JOIN threads t ON t.session_id = te.session_id
          LEFT JOIN simplifica_checkpoints cp ON cp.session_id = te.session_id
          WHERE te.event_type = 'MESSAGE_INCOMING'
            AND te.occurred_at BETWEEN $1 AND $2
            AND (
              t.attention_mode = 'SIMPLIFICA'
              OR cp.session_id IS NOT NULL
              OR EXISTS (
                SELECT 1
                FROM thread_events mode_ev
                WHERE mode_ev.session_id = te.session_id
                  AND mode_ev.event_type = 'ATTENTION_MODE_CHANGED'
                  AND (mode_ev.from_value = 'SIMPLIFICA' OR mode_ev.to_value = 'SIMPLIFICA')
              )
            )
          GROUP BY te.session_id
        ),
        simplifica_responses AS (
          SELECT DISTINCT a.session_id
          FROM simplifica_attempts a
          JOIN thread_events te ON te.session_id = a.session_id
          WHERE te.event_type = 'MESSAGE_OUTGOING'
            AND te.event_source NOT IN ('HUMAN', 'SYSTEM')
            AND COALESCE(te.metadata->>'externalEcho', 'false') <> 'true'
            AND te.occurred_at >= a.first_incoming_at
            AND te.occurred_at <= $2
        ),
        precheck AS (
          SELECT
            COUNT(*) FILTER (WHERE event_type = 'PRECHECK_PING' AND metadata->>'available' = 'true')::int AS pre_ok,
            COUNT(*) FILTER (WHERE event_type = 'PRECHECK_PING')::int AS pre_total
          FROM thread_events
          WHERE event_type = 'PRECHECK_PING'
            AND occurred_at BETWEEN $1 AND $2
        )
        SELECT
          COUNT(DISTINCT sr.session_id)::int AS simplifica_ok,
          COUNT(DISTINCT sa.session_id)::int AS simplifica_total,
          precheck.pre_ok,
          precheck.pre_total
        FROM precheck
        LEFT JOIN simplifica_attempts sa ON true
        LEFT JOIN simplifica_responses sr ON sr.session_id = sa.session_id
        GROUP BY precheck.pre_ok, precheck.pre_total
      `,
        f.from,
        f.to,
      ),

      this.prisma.$queryRawUnsafe<{ avg_ms: string | null }[]>(
        `
        SELECT AVG(
          EXTRACT(EPOCH FROM (te.occurred_at - (te.metadata->>'queueEnteredAt')::timestamptz)) * 1000
        )::bigint AS avg_ms
        FROM thread_events te
        WHERE te.event_type = 'THREAD_ASSIGNED'
          AND te.metadata->>'assignmentSource' IN ('claim', 'auto_single', 'auto_sticky', 'auto_round_robin')
          AND te.occurred_at BETWEEN $1 AND $2
          AND (te.metadata->>'queueEnteredAt') IS NOT NULL
      `,
        f.from,
        f.to,
      ),
    ]);

    return { funnelRows, availRows, waitRows };
  }

  async findLeadsRaw(f: SanitizedFilters) {
    const params: unknown[] = [f.from, f.to];
    const extraConds: string[] = [];
    if (f.sex) extraConds.push(`lsa.sex = $${params.push(f.sex)}`);
    if (f.ageRange)
      extraConds.push(`lsa.age_range = $${params.push(f.ageRange)}`);
    const canalParamIdx = f.canal ? params.push(f.canal) : null;
    const extraFilters = extraConds.map((c) => `AND ${c}`).join(' ');
    const canalFilter = canalParamIdx ? `AND lt.canal = $${canalParamIdx}` : '';
    const canalJoin = f.canal
      ? `JOIN lead_trazabilidad lt ON lt.session_id = lsa.session_id`
      : '';

    const [pyramid, byChannel, lostByStage] = await Promise.all([
      this.prisma.$queryRawUnsafe<
        { age_range: string; sex: string; count: string }[]
      >(
        `
        SELECT lsa.age_range, lsa.sex, COUNT(*)::int AS count
        FROM lead_sales_analysis lsa
        ${canalJoin}
        WHERE lsa.created_at BETWEEN $1 AND $2
          ${extraFilters} ${canalFilter}
        GROUP BY lsa.age_range, lsa.sex
        ORDER BY lsa.age_range, lsa.sex
      `,
        ...params,
      ),

      this.prisma.$queryRawUnsafe<{ canal: string; count: string }[]>(
        `
        SELECT lt.canal, COUNT(DISTINCT lsa.session_id)::int AS count
        FROM lead_sales_analysis lsa
        JOIN lead_trazabilidad lt ON lt.session_id = lsa.session_id
        WHERE lsa.created_at BETWEEN $1 AND $2
          ${extraFilters} ${canalFilter}
        GROUP BY lt.canal ORDER BY count DESC
      `,
        ...params,
      ),

      this.prisma.$queryRawUnsafe<
        {
          lost_at_stage: string | null;
          lost_at_substage: string | null;
          count: string;
        }[]
      >(
        `
        SELECT lsa.lost_at_stage, lsa.lost_at_substage, COUNT(*)::int AS count
        FROM lead_sales_analysis lsa
        ${canalJoin}
        WHERE lsa.result = 'PERDIDO'
          AND lsa.created_at BETWEEN $1 AND $2
          ${extraFilters} ${canalFilter}
        GROUP BY lsa.lost_at_stage, lsa.lost_at_substage ORDER BY count DESC
      `,
        ...params,
      ),
    ]);

    return { pyramid, byChannel, lostByStage };
  }

  async findVentasRaw(f: SanitizedFilters) {
    const rowsParams: unknown[] = [f.from, f.to];
    const rowsFilters = this.buildOptionalFilters(rowsParams, f, {
      lsa: 'lsa',
      lt: 'lt',
    });
    const rowsLsaJoin = this.buildLeadSalesAnalysisJoin(
      f,
      'lsa',
      'sr.session_id',
    );
    const rowsCanalJoin = this.buildLeadTrazabilidadJoin(
      f,
      'lt',
      'sr.session_id',
    );

    const totalsParams: unknown[] = [f.from, f.to];
    const totalsFilters = this.buildOptionalFilters(totalsParams, f, {
      lsa: 'lsa',
      lt: 'lt',
    });
    const totalsLsaJoin = this.buildLeadSalesAnalysisJoin(
      f,
      'lsa',
      'sr.session_id',
    );
    const totalsCanalJoin = this.buildLeadTrazabilidadJoin(
      f,
      'lt',
      'sr.session_id',
    );

    const actorsParams: unknown[] = [f.from, f.to];
    const actorsTotalFilters = this.buildOptionalFilters(actorsParams, f, {
      lsa: 'lsa_all',
      lt: 'lt_all',
    });
    const actorsBoughtFilters = this.buildOptionalFilters(actorsParams, f, {
      lsa: 'lsa_bought',
      lt: 'lt_bought',
    });
    const actorsTotalLsaJoin = this.buildLeadSalesAnalysisJoin(
      f,
      'lsa_all',
      't_all.session_id',
    );
    const actorsTotalCanalJoin = this.buildLeadTrazabilidadJoin(
      f,
      'lt_all',
      't_all.session_id',
    );
    const actorsBoughtLsaJoin = this.buildLeadSalesAnalysisJoin(
      f,
      'lsa_bought',
      'sr.session_id',
    );
    const actorsBoughtCanalJoin = this.buildLeadTrazabilidadJoin(
      f,
      'lt_bought',
      'sr.session_id',
    );

    const [rows, totals, actors] = await Promise.all([
      this.prisma.$queryRawUnsafe<{ modality: string; count: string }[]>(
        `
        SELECT sr.modality, COUNT(*)::int AS count
        FROM sales_record sr
        ${rowsLsaJoin}
        ${rowsCanalJoin}
        WHERE sr.fecha BETWEEN $1::date AND $2::date
          AND sr.deleted_at IS NULL
          ${rowsFilters}
        GROUP BY sr.modality ORDER BY count DESC
      `,
        ...rowsParams,
      ),

      this.prisma.$queryRawUnsafe<{ total: string; via_thread: string }[]>(
        `
        SELECT
          COUNT(*)::int                                          AS total,
          COUNT(*) FILTER (WHERE sr.session_id IS NOT NULL)::int AS via_thread
        FROM sales_record sr
        ${totalsLsaJoin}
        ${totalsCanalJoin}
        WHERE sr.fecha BETWEEN $1::date AND $2::date
          AND sr.deleted_at IS NULL
          ${totalsFilters}
      `,
        ...totalsParams,
      ),

      this.prisma.$queryRawUnsafe<
        { actors_bought: string; actors_total: string }[]
      >(
        `
        SELECT
          COUNT(DISTINCT t_bought.actor_external_id)::int AS actors_bought,
          COUNT(DISTINCT t_all.actor_external_id)::int    AS actors_total
        FROM threads t_all
        ${actorsTotalLsaJoin}
        ${actorsTotalCanalJoin}
        LEFT JOIN (
          SELECT DISTINCT th.actor_external_id
          FROM sales_record sr
          JOIN threads th ON th.session_id = sr.session_id
          ${actorsBoughtLsaJoin}
          ${actorsBoughtCanalJoin}
          WHERE sr.deleted_at IS NULL
            AND sr.fecha BETWEEN $1::date AND $2::date
            AND sr.session_id IS NOT NULL
            ${actorsBoughtFilters}
        ) t_bought ON t_bought.actor_external_id = t_all.actor_external_id
        WHERE t_all.created_at BETWEEN $1 AND $2
          ${actorsTotalFilters}
      `,
        ...actorsParams,
      ),
    ]);

    return { rows, totals, actors };
  }

  async findSemanalRaw(f: SanitizedFilters): Promise<any[]> {
    const params: unknown[] = [f.from, f.to];
    const extraConds: string[] = [];
    if (f.sex) extraConds.push(`lsa.sex = $${params.push(f.sex)}`);
    if (f.ageRange)
      extraConds.push(`lsa.age_range = $${params.push(f.ageRange)}`);
    if (f.canal) extraConds.push(`lt.canal = $${params.push(f.canal)}`);
    const extraFilters = extraConds.map((c) => `AND ${c}`).join(' ');

    const needsLsa = !!(f.sex || f.ageRange);
    const lsaJoin = needsLsa
      ? `LEFT JOIN lead_sales_analysis lsa ON lsa.session_id = t.session_id`
      : '';
    const canalJoin = f.canal
      ? `JOIN lead_trazabilidad lt ON lt.session_id = t.session_id`
      : '';

    return this.prisma.$queryRawUnsafe<any[]>(
      `
      SELECT
        date_trunc('week', te.occurred_at)                AS semana_inicio,
        date_trunc('week', te.occurred_at) + INTERVAL '6 days' AS semana_fin,
        COUNT(DISTINCT te.session_id)::int                AS threads_distintos,
        COUNT(*) FILTER (WHERE te.event_type = 'MESSAGE_INCOMING')::int AS mensajes_entrantes,
        COUNT(*) FILTER (WHERE te.event_type = 'MESSAGE_OUTGOING')::int AS mensajes_salientes
      FROM thread_events te
      JOIN threads t ON t.session_id = te.session_id
      ${lsaJoin}
      ${canalJoin}
      WHERE te.occurred_at BETWEEN $1 AND $2
        ${extraFilters}
      GROUP BY 1, 2
      ORDER BY 1 ASC
    `,
      ...params,
    );
  }

  async findAnunciosRaw(f: SanitizedFilters) {
    const params: unknown[] = [f.from, f.to];
    const extraConds: string[] = [`lt.tiene_anuncio = true`];
    if (f.sex) extraConds.push(`lsa.sex = $${params.push(f.sex)}`);
    if (f.ageRange)
      extraConds.push(`lsa.age_range = $${params.push(f.ageRange)}`);
    if (f.canal) extraConds.push(`lt.canal = $${params.push(f.canal)}`);
    const where = extraConds.join(' AND ');

    const needsLsa = !!(f.sex || f.ageRange);
    const lsaJoin = needsLsa
      ? `LEFT JOIN lead_sales_analysis lsa ON lsa.session_id = t.session_id`
      : '';

    const [byChannel, totals] = await Promise.all([
      this.prisma.$queryRawUnsafe<
        { canal: string; anuncios: string; conversaciones: string }[]
      >(
        `
        SELECT
          lt.canal,
          COUNT(DISTINCT lt.anuncio_id)::int AS anuncios,
          COUNT(DISTINCT t.session_id)::int  AS conversaciones
        FROM threads t
        JOIN lead_trazabilidad lt ON lt.session_id = t.session_id
        ${lsaJoin}
        WHERE t.created_at BETWEEN $1 AND $2
          AND ${where}
        GROUP BY lt.canal ORDER BY conversaciones DESC
      `,
        ...params,
      ),

      this.prisma.$queryRawUnsafe<
        { total_anuncios: string; total_conversaciones: string }[]
      >(
        `
        SELECT
          COUNT(DISTINCT lt.anuncio_id)::int AS total_anuncios,
          COUNT(DISTINCT t.session_id)::int  AS total_conversaciones
        FROM threads t
        JOIN lead_trazabilidad lt ON lt.session_id = t.session_id
        ${lsaJoin}
        WHERE t.created_at BETWEEN $1 AND $2
          AND ${where}
      `,
        ...params,
      ),
    ]);

    return { byChannel, totals };
  }

  async findAgentesRaw(f: SanitizedFilters) {
    const ventasParams: unknown[] = [f.from, f.to];
    const ventasConds: string[] = [];
    if (f.sex) ventasConds.push(`lsa.sex = $${ventasParams.push(f.sex)}`);
    if (f.ageRange)
      ventasConds.push(`lsa.age_range = $${ventasParams.push(f.ageRange)}`);
    if (f.canal) ventasConds.push(`lt.canal = $${ventasParams.push(f.canal)}`);
    const ventasExtra = ventasConds.map((c) => `AND ${c}`).join(' ');
    const needsLsaVentas = !!(f.sex || f.ageRange);
    const ventasLsaJoin = needsLsaVentas
      ? `LEFT JOIN lead_sales_analysis lsa ON lsa.session_id = sr.session_id`
      : '';
    const ventasCanalJoin = f.canal
      ? `LEFT JOIN lead_trazabilidad lt ON lt.session_id = sr.session_id`
      : '';

    const leadsParams: unknown[] = [f.from, f.to];
    const leadsConds: string[] = [];
    if (f.sex) leadsConds.push(`lsa.sex = $${leadsParams.push(f.sex)}`);
    if (f.ageRange)
      leadsConds.push(`lsa.age_range = $${leadsParams.push(f.ageRange)}`);
    if (f.canal) leadsConds.push(`lt.canal = $${leadsParams.push(f.canal)}`);
    const leadsExtra = leadsConds.map((c) => `AND ${c}`).join(' ');
    const needsLsaLeads = !!(f.sex || f.ageRange);
    const leadsLsaJoin = needsLsaLeads
      ? `LEFT JOIN lead_sales_analysis lsa ON lsa.session_id = t.session_id`
      : '';
    const leadsCanalJoin = f.canal
      ? `LEFT JOIN lead_trazabilidad lt ON lt.session_id = t.session_id`
      : '';

    const [ventasRows, leadsRows] = await Promise.all([
      this.prisma.$queryRawUnsafe<
        {
          user_id: number | null;
          nombre: string | null;
          apellido: string | null;
          count: string;
        }[]
      >(
        `
        SELECT sr.seller_user_id AS user_id, u.nombre, u.apellido, COUNT(*)::int AS count
        FROM sales_record sr
        LEFT JOIN usuarios u ON u.id = sr.seller_user_id
        ${ventasLsaJoin}
        ${ventasCanalJoin}
        WHERE sr.fecha BETWEEN $1::date AND $2::date
          AND sr.deleted_at IS NULL
          ${ventasExtra}
        GROUP BY sr.seller_user_id, u.nombre, u.apellido
        ORDER BY count DESC
      `,
        ...ventasParams,
      ),

      this.prisma.$queryRawUnsafe<
        {
          user_id: number | null;
          nombre: string | null;
          apellido: string | null;
          count: string;
        }[]
      >(
        `
        SELECT t.assigned_user_id AS user_id, u.nombre, u.apellido, COUNT(DISTINCT t.session_id)::int AS count
        FROM threads t
        LEFT JOIN usuarios u ON u.id = t.assigned_user_id
        ${leadsLsaJoin}
        ${leadsCanalJoin}
        WHERE t.created_at BETWEEN $1 AND $2
          AND t.assigned_user_id IS NOT NULL
          ${leadsExtra}
        GROUP BY t.assigned_user_id, u.nombre, u.apellido
        ORDER BY count DESC
      `,
        ...leadsParams,
      ),
    ]);

    return { ventasRows, leadsRows };
  }

  async findAvailabilityRaw(from: Date, to: Date) {
    const [simplificaRows, precheckRows] = await Promise.all([
      this.prisma.$queryRawUnsafe<
        { ok_count: string; fail_count: string; total: string }[]
      >(
        `
        WITH
        attempts AS (
          SELECT te.session_id, MIN(te.occurred_at) AS first_incoming_at
          FROM thread_events te
          JOIN threads t ON t.session_id = te.session_id
          LEFT JOIN simplifica_checkpoints cp ON cp.session_id = te.session_id
          WHERE te.event_type = 'MESSAGE_INCOMING'
            AND te.occurred_at BETWEEN $1 AND $2
            AND (
              t.attention_mode = 'SIMPLIFICA'
              OR cp.session_id IS NOT NULL
              OR EXISTS (
                SELECT 1
                FROM thread_events mode_ev
                WHERE mode_ev.session_id = te.session_id
                  AND mode_ev.event_type = 'ATTENTION_MODE_CHANGED'
                  AND (mode_ev.from_value = 'SIMPLIFICA' OR mode_ev.to_value = 'SIMPLIFICA')
              )
            )
          GROUP BY te.session_id
        ),
        responses AS (
          SELECT DISTINCT a.session_id
          FROM attempts a
          JOIN thread_events te ON te.session_id = a.session_id
          WHERE te.event_type = 'MESSAGE_OUTGOING'
            AND te.event_source NOT IN ('HUMAN', 'SYSTEM')
            AND COALESCE(te.metadata->>'externalEcho', 'false') <> 'true'
            AND te.occurred_at >= a.first_incoming_at
            AND te.occurred_at <= $2
        )
        SELECT
          COUNT(DISTINCT responses.session_id)::int AS ok_count,
          (COUNT(DISTINCT attempts.session_id) - COUNT(DISTINCT responses.session_id))::int AS fail_count,
          COUNT(DISTINCT attempts.session_id)::int AS total
        FROM attempts
        LEFT JOIN responses ON responses.session_id = attempts.session_id
      `,
        from,
        to,
      ),

      this.prisma.$queryRawUnsafe<
        { ok_count: string; fail_count: string; total: string }[]
      >(
        `
        SELECT
          COUNT(*) FILTER (WHERE metadata->>'available' = 'true')::int  AS ok_count,
          COUNT(*) FILTER (WHERE metadata->>'available' = 'false')::int AS fail_count,
          COUNT(*)::int AS total
        FROM thread_events
        WHERE event_type = 'PRECHECK_PING'
          AND occurred_at BETWEEN $1 AND $2
      `,
        from,
        to,
      ),
    ]);

    return { simplificaRows, precheckRows };
  }
}
