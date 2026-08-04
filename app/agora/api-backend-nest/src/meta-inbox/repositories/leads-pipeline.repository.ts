import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { LeadsFilterDto, PipelineFilterDto } from '../dto';

export interface LeadRow {
  session_id: string;
  actor_external_id: string;
  object_type: string;
  thread_status: string;
  attention_mode: string;
  thread_stage: string;
  thread_flow: string | null;
  last_message_at: Date | null;
  opened_at: Date;
  closed_at: Date | null;
  created_at: Date;
  display_name: string | null;
  phone: string | null;
  rut: string | null;
  first_name: string | null;
  last_name: string | null;
  lead_result: string | null;
  lead_type: string | null;
  age_range: string | null;
  lead_sex: string | null;
  customer_type: string | null;
  purchase_intent: string | null;
  plan_contracted: string | null;
  sale_type: string | null;
  loss_reason: string | null;
  verbalization_tags: string[] | null;
  actor_score: string | null;
  actor_lifecycle: string | null;
  offers: Array<{
    codigo: string;
    nombre_plan: string;
    precio_base: string;
    decision: string;
  }> | null;
  // Trazabilidad (vista lead_trazabilidad): fuente única de canal + anuncio + venta.
  canal: string;
  tiene_anuncio: boolean;
  anuncio_titulo: string | null;
  tiene_venta: boolean;
}

function defaultDateFrom(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
}

function defaultDateTo(): string {
  const d = new Date();
  return new Date(
    d.getFullYear(),
    d.getMonth() + 1,
    0,
    23,
    59,
    59,
    999,
  ).toISOString();
}

/**
 * Lecturas SQL de leads/pipeline (vista lead_trazabilidad + threads + lead_sales_analysis).
 * La construccion del WHERE a partir de los filtros del DTO vive aca porque es
 * parte de "como se lee" el dato, no logica de negocio del dominio de leads.
 */
@Injectable()
export class LeadsPipelineRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findLeads(
    filters: LeadsFilterDto,
  ): Promise<{ items: LeadRow[]; total: number }> {
    const dateFrom = filters.dateFrom ?? defaultDateFrom();
    const dateTo = filters.dateTo ?? defaultDateTo();
    const limit = filters.limit ?? 50;
    const offset = filters.offset ?? 0;

    const params: unknown[] = [dateFrom, dateTo];
    const conds: string[] = [
      `COALESCE(t.last_message_at, t.created_at) >= $1`,
      `COALESCE(t.last_message_at, t.created_at) <= $2`,
    ];

    if (filters.status) {
      conds.push(`t.thread_status = $${params.push(filters.status)}`);
    }
    if (filters.mode) {
      conds.push(`t.attention_mode = $${params.push(filters.mode)}`);
    }
    if (filters.stage) {
      conds.push(`t.thread_stage = $${params.push(filters.stage)}`);
    }
    if (filters.flow === 'null') {
      conds.push(`COALESCE(t.thread_flow, sf.derived_flow) IS NULL`);
    } else if (filters.flow) {
      conds.push(
        `COALESCE(t.thread_flow, sf.derived_flow) = $${params.push(filters.flow)}`,
      );
    }
    if (filters.leadResult) {
      conds.push(`lsa.result::text = $${params.push(filters.leadResult)}`);
    }
    if (filters.ageRange) {
      conds.push(`lsa.age_range::text = $${params.push(filters.ageRange)}`);
    }
    if (filters.sex) {
      conds.push(`lsa.sex::text = $${params.push(filters.sex)}`);
    }
    if (filters.lifecycle) {
      conds.push(`alc.state::text = $${params.push(filters.lifecycle)}`);
    }
    if (filters.canal) {
      conds.push(`lt.canal = $${params.push(filters.canal)}`);
    }
    if (filters.anuncio === 'con') {
      conds.push(`lt.tiene_anuncio = true`);
    } else if (filters.anuncio === 'sin') {
      conds.push(`lt.tiene_anuncio = false`);
    }

    const where = `WHERE ${conds.join(' AND ')}`;
    const filterParamCount = params.length;

    params.push(limit);
    const limitClause = `LIMIT $${params.length}`;
    params.push(offset);
    const offsetClause = `OFFSET $${params.length}`;

    const sql = `
      SELECT
        t.session_id,
        t.actor_external_id,
        t.object_type,
        t.thread_status,
        t.attention_mode,
        t.thread_stage,
        COALESCE(t.thread_flow, sf.derived_flow) AS thread_flow,
        t.last_message_at,
        t.opened_at,
        t.closed_at,
        t.created_at,
        c.display_name,
        c.phone,
        c.rut,
        c.first_name,
        c.last_name,
        lsa.result::text          AS lead_result,
        lsa.lead_type::text       AS lead_type,
        lsa.age_range::text       AS age_range,
        lsa.sex::text             AS lead_sex,
        lsa.customer_type,
        lsa.purchase_intent,
        lsa.plan_contracted,
        lsa.sale_type,
        lsa.loss_reason,
        lsa.verbalization_tags,
        als.score::text           AS actor_score,
        alc.state::text           AS actor_lifecycle,
        (
          SELECT json_agg(json_build_object(
            'codigo',      toe.codigo,
            'nombre_plan', toe.nombre_plan,
            'precio_base', toe.precio_base::text,
            'decision',    toe.decision
          ) ORDER BY toe.created_at)
          FROM thread_offer_events toe
          WHERE toe.session_id = t.session_id
        ) AS offers,
        lt.canal,
        lt.tiene_anuncio,
        lt.anuncio_titulo,
        (lt.venta_id IS NOT NULL) AS tiene_venta
      FROM threads t
      LEFT JOIN LATERAL (
        SELECT st.thread_flow AS derived_flow
        FROM stage_templates st
        WHERE st.stage_actual = t.thread_stage
          AND st.activo = true
          AND st.thread_flow IS NOT NULL
        LIMIT 1
      ) sf ON true
      LEFT JOIN meta_inbox_contacts c
        ON c.actor_external_id = t.actor_external_id
       AND c.object_type = t.object_type
      LEFT JOIN lead_sales_analysis lsa ON lsa.session_id = t.session_id
      LEFT JOIN actor_score als ON als.actor_external_id = t.actor_external_id
      LEFT JOIN (
        SELECT DISTINCT ON (actor_external_id) actor_external_id, state
        FROM actor_lifecycle
        ORDER BY actor_external_id, occurred_at DESC
      ) alc ON alc.actor_external_id = t.actor_external_id
      LEFT JOIN lead_trazabilidad lt ON lt.session_id = t.session_id
      ${where}
      ORDER BY t.last_message_at DESC NULLS LAST
      ${limitClause} ${offsetClause}
    `;

    const countSql = `
      SELECT COUNT(*)::int AS total
      FROM threads t
      LEFT JOIN LATERAL (
        SELECT st.thread_flow AS derived_flow
        FROM stage_templates st
        WHERE st.stage_actual = t.thread_stage
          AND st.activo = true
          AND st.thread_flow IS NOT NULL
        LIMIT 1
      ) sf ON true
      LEFT JOIN meta_inbox_contacts c
        ON c.actor_external_id = t.actor_external_id
       AND c.object_type = t.object_type
      LEFT JOIN lead_sales_analysis lsa ON lsa.session_id = t.session_id
      LEFT JOIN (
        SELECT DISTINCT ON (actor_external_id) actor_external_id, state
        FROM actor_lifecycle
        ORDER BY actor_external_id, occurred_at DESC
      ) alc ON alc.actor_external_id = t.actor_external_id
      LEFT JOIN lead_trazabilidad lt ON lt.session_id = t.session_id
      ${where}
    `;

    const filterParams = params.slice(0, filterParamCount);
    const [items, countRows] = await Promise.all([
      this.prisma.$queryRawUnsafe<LeadRow[]>(sql, ...params),
      this.prisma.$queryRawUnsafe<{ total: number }[]>(
        countSql,
        ...filterParams,
      ),
    ]);

    return { items, total: countRows[0]?.total ?? 0 };
  }

  findPipelineRows(filters: PipelineFilterDto): Promise<LeadRow[]> {
    const dateFrom = filters.dateFrom ?? defaultDateFrom();
    const dateTo = filters.dateTo ?? defaultDateTo();

    const params: unknown[] = [dateFrom, dateTo];
    const conds: string[] = [
      `COALESCE(t.last_message_at, t.created_at) >= $1`,
      `COALESCE(t.last_message_at, t.created_at) <= $2`,
    ];

    if (filters.flow === 'null') {
      conds.push(`COALESCE(t.thread_flow, sf.derived_flow) IS NULL`);
    } else if (filters.flow) {
      conds.push(
        `COALESCE(t.thread_flow, sf.derived_flow) = $${params.push(filters.flow)}`,
      );
    }
    if (filters.status) {
      conds.push(`t.thread_status = $${params.push(filters.status)}`);
    }
    if (filters.mode) {
      conds.push(`t.attention_mode = $${params.push(filters.mode)}`);
    }
    if (filters.leadResult) {
      conds.push(`lsa.result::text = $${params.push(filters.leadResult)}`);
    }

    params.push(500); // hard cap — pipeline is a visual board, not paginated
    const limitClause = `LIMIT $${params.length}`;

    const where = `WHERE ${conds.join(' AND ')}`;

    const sql = `
      SELECT
        t.session_id,
        t.actor_external_id,
        t.object_type,
        t.thread_status,
        t.attention_mode,
        t.thread_stage,
        COALESCE(t.thread_flow, sf.derived_flow) AS thread_flow,
        t.last_message_at,
        t.opened_at,
        t.closed_at,
        t.created_at,
        c.display_name,
        c.phone,
        c.rut,
        c.first_name,
        c.last_name,
        lsa.result::text          AS lead_result,
        lsa.lead_type::text       AS lead_type,
        lsa.age_range::text       AS age_range,
        lsa.sex::text             AS lead_sex,
        lsa.customer_type,
        lsa.purchase_intent,
        lsa.plan_contracted,
        lsa.sale_type,
        lsa.loss_reason,
        lsa.verbalization_tags,
        als.score::text           AS actor_score,
        alc.state::text           AS actor_lifecycle,
        (
          SELECT json_agg(json_build_object(
            'codigo',      toe.codigo,
            'nombre_plan', toe.nombre_plan,
            'precio_base', toe.precio_base::text,
            'decision',    toe.decision
          ) ORDER BY toe.created_at)
          FROM thread_offer_events toe
          WHERE toe.session_id = t.session_id
        ) AS offers,
        lt.canal,
        lt.tiene_anuncio,
        lt.anuncio_titulo,
        (lt.venta_id IS NOT NULL) AS tiene_venta
      FROM threads t
      LEFT JOIN LATERAL (
        SELECT st.thread_flow AS derived_flow
        FROM stage_templates st
        WHERE st.stage_actual = t.thread_stage
          AND st.activo = true
          AND st.thread_flow IS NOT NULL
        LIMIT 1
      ) sf ON true
      LEFT JOIN meta_inbox_contacts c
        ON c.actor_external_id = t.actor_external_id
       AND c.object_type = t.object_type
      LEFT JOIN lead_sales_analysis lsa ON lsa.session_id = t.session_id
      LEFT JOIN actor_score als ON als.actor_external_id = t.actor_external_id
      LEFT JOIN (
        SELECT DISTINCT ON (actor_external_id) actor_external_id, state
        FROM actor_lifecycle
        ORDER BY actor_external_id, occurred_at DESC
      ) alc ON alc.actor_external_id = t.actor_external_id
      LEFT JOIN lead_trazabilidad lt ON lt.session_id = t.session_id
      ${where}
      ORDER BY t.last_message_at DESC NULLS LAST
      ${limitClause}
    `;

    return this.prisma.$queryRawUnsafe<LeadRow[]>(sql, ...params);
  }

  async getFlowStageOrder(flow: string | null): Promise<string[]> {
    // null flow = sin clasificar — threads stuck at inicio before entering any flow
    if (!flow || flow === 'null') return ['inicio'];

    const rows = await this.prisma.$queryRawUnsafe<{ stage_actual: string }[]>(
      `SELECT stage_actual
       FROM (
         SELECT stage_actual, MIN(flow_order) AS ord
         FROM stage_templates
         WHERE thread_flow = $1 AND activo = true
         GROUP BY stage_actual
       ) sub
       ORDER BY ord NULLS LAST, stage_actual`,
      flow,
    );
    return rows.map((r) => r.stage_actual);
  }
}
