import { Injectable } from '@nestjs/common';
import { EstadisticasRepository } from './repositories/estadisticas.repository';

export type Filters = {
  from: Date;
  to: Date;
  canal?: string;
  sex?: string;
  ageRange?: string;
};

export type FunnelResult = {
  total_threads: number;
  responded: number;
  reached_human: number;
  won: number;
  responded_pct: number;
  reached_human_pct: number;
  won_pct: number;
  simplifica_ok_pct: number;
  precheck_ok_pct: number;
  avg_queue_wait_ms: number | null;
};

export type PyramidRow = { age_range: string; sex: string; count: number };

export type LeadsResult = {
  pyramid: PyramidRow[];
  by_channel: { canal: string; count: number }[];
  lost_by_stage: {
    lost_at_stage: string | null;
    lost_at_substage: string | null;
    count: number;
  }[];
};

export type VentasResult = {
  total: number;
  via_thread: number;
  actors_bought: number;
  actors_total: number;
  by_modality: { modality: string; count: number }[];
};

export type AvailabilityResult = {
  simplifica: { ok: number; fail: number; total: number; ok_pct: number };
  precheck: { ok: number; fail: number; total: number; ok_pct: number };
};

export type SemanalRow = {
  semana_inicio: string;
  semana_fin: string;
  threads_distintos: number;
  mensajes_entrantes: number;
  mensajes_salientes: number;
};

export type CanalesResult = { canal: string }[];

export type AnunciosResult = {
  total_anuncios: number;
  total_conversaciones_con_anuncio: number;
  by_channel: { canal: string; anuncios: number; conversaciones: number }[];
};

export type AgenteRow = {
  user_id: number | null;
  nombre: string | null;
  count: number;
};

export type AgentesResult = {
  ventas_por_vendedor: AgenteRow[];
  leads_por_agente: AgenteRow[];
};

const VALID_SEXES = new Set(['MASCULINO', 'FEMENINO', 'NO_IDENTIFICADO']);
const VALID_AGE_RANGES = new Set([
  'RANGO_18_24',
  'RANGO_25_34',
  'RANGO_35_44',
  'RANGO_45_54',
  'RANGO_55_64',
  'RANGO_65_PLUS',
  'NO_DEFINIDO',
]);
// Vocabulario canónico de la vista lead_trazabilidad (docs-internal/activos/PLAN_TRAZABILIDAD_CANAL_ANUNCIO.md).
const VALID_CANALES = new Set([
  'WHATSAPP',
  'MARKETPLACE',
  'FANPAGE',
  'INSTAGRAM',
]);

function sanitize(
  value: string | undefined,
  allowed: Set<string>,
): string | undefined {
  if (!value) return undefined;
  return allowed.has(value) ? value : undefined;
}

function nombreCompleto(
  nombre: string | null,
  apellido: string | null,
): string | null {
  const full = [nombre, apellido].filter(Boolean).join(' ').trim();
  return full || null;
}

@Injectable()
export class EstadisticasService {
  constructor(private readonly repo: EstadisticasRepository) {}

  getCanales(from: Date, to: Date): Promise<CanalesResult> {
    return this.repo.findCanales(from, to);
  }

  async getFunnel(f: Filters): Promise<FunnelResult> {
    const canal = sanitize(f.canal, VALID_CANALES);
    const sex = sanitize(f.sex, VALID_SEXES);
    const ageRange = sanitize(f.ageRange, VALID_AGE_RANGES);

    const { funnelRows, availRows, waitRows } = await this.repo.findFunnelRaw({
      from: f.from,
      to: f.to,
      canal,
      sex,
      ageRange,
    });

    const r = funnelRows[0];
    const a = availRows[0];
    const total = Number(r.total_threads) || 0;
    const responded = Number(r.responded) || 0;
    const reachedHuman = Number(r.reached_human) || 0;
    const won = Number(r.won) || 0;
    const simplificaTotal = Number(a?.simplifica_total) || 0;
    const preTotal = Number(a?.pre_total) || 0;
    const simplificaOk = Number(a?.simplifica_ok) || 0;

    return {
      total_threads: total,
      responded,
      reached_human: reachedHuman,
      won,
      responded_pct: total > 0 ? Math.round((responded / total) * 100) : 0,
      reached_human_pct:
        total > 0 ? Math.round((reachedHuman / total) * 100) : 0,
      won_pct: total > 0 ? Math.round((won / total) * 100) : 0,
      simplifica_ok_pct:
        simplificaTotal > 0
          ? Math.round((simplificaOk / simplificaTotal) * 100)
          : 0,
      precheck_ok_pct:
        preTotal > 0 ? Math.round((Number(a?.pre_ok) / preTotal) * 100) : 0,
      avg_queue_wait_ms:
        waitRows[0]?.avg_ms != null ? Number(waitRows[0].avg_ms) : null,
    };
  }

  async getLeads(f: Filters): Promise<LeadsResult> {
    const canal = sanitize(f.canal, VALID_CANALES);
    const sex = sanitize(f.sex, VALID_SEXES);
    const ageRange = sanitize(f.ageRange, VALID_AGE_RANGES);

    const { pyramid, byChannel, lostByStage } = await this.repo.findLeadsRaw({
      from: f.from,
      to: f.to,
      canal,
      sex,
      ageRange,
    });

    return {
      pyramid: pyramid.map((r) => ({ ...r, count: Number(r.count) })),
      by_channel: byChannel.map((r) => ({ ...r, count: Number(r.count) })),
      lost_by_stage: lostByStage.map((r) => ({ ...r, count: Number(r.count) })),
    };
  }

  async getVentas(f: Filters): Promise<VentasResult> {
    const canal = sanitize(f.canal, VALID_CANALES);
    const sex = sanitize(f.sex, VALID_SEXES);
    const ageRange = sanitize(f.ageRange, VALID_AGE_RANGES);

    const { rows, totals, actors } = await this.repo.findVentasRaw({
      from: f.from,
      to: f.to,
      canal,
      sex,
      ageRange,
    });

    const t = totals[0];
    const a = actors[0];
    return {
      total: Number(t?.total) || 0,
      via_thread: Number(t?.via_thread) || 0,
      actors_bought: Number(a?.actors_bought) || 0,
      actors_total: Number(a?.actors_total) || 0,
      by_modality: rows.map((r) => ({ ...r, count: Number(r.count) })),
    };
  }

  async getSemanal(f: Filters): Promise<SemanalRow[]> {
    const canal = sanitize(f.canal, VALID_CANALES);
    const sex = sanitize(f.sex, VALID_SEXES);
    const ageRange = sanitize(f.ageRange, VALID_AGE_RANGES);

    const rows = await this.repo.findSemanalRaw({
      from: f.from,
      to: f.to,
      canal,
      sex,
      ageRange,
    });

    return rows.map((r) => ({
      semana_inicio:
        r.semana_inicio instanceof Date
          ? r.semana_inicio.toISOString().slice(0, 10)
          : r.semana_inicio,
      semana_fin:
        r.semana_fin instanceof Date
          ? r.semana_fin.toISOString().slice(0, 10)
          : r.semana_fin,
      threads_distintos: Number(r.threads_distintos),
      mensajes_entrantes: Number(r.mensajes_entrantes),
      mensajes_salientes: Number(r.mensajes_salientes),
    }));
  }

  /** "Anuncios → conversaciones únicas por canal" (complemento pedido para el Dashboard). */
  async getAnuncios(f: Filters): Promise<AnunciosResult> {
    const canal = sanitize(f.canal, VALID_CANALES);
    const sex = sanitize(f.sex, VALID_SEXES);
    const ageRange = sanitize(f.ageRange, VALID_AGE_RANGES);

    const { byChannel, totals } = await this.repo.findAnunciosRaw({
      from: f.from,
      to: f.to,
      canal,
      sex,
      ageRange,
    });

    const t = totals[0];
    return {
      total_anuncios: Number(t?.total_anuncios) || 0,
      total_conversaciones_con_anuncio: Number(t?.total_conversaciones) || 0,
      by_channel: byChannel.map((r) => ({
        canal: r.canal,
        anuncios: Number(r.anuncios),
        conversaciones: Number(r.conversaciones),
      })),
    };
  }

  /** Cortes por agente: ventas por vendedor y leads atendidos por agente asignado. */
  async getAgentes(f: Filters): Promise<AgentesResult> {
    const canal = sanitize(f.canal, VALID_CANALES);
    const sex = sanitize(f.sex, VALID_SEXES);
    const ageRange = sanitize(f.ageRange, VALID_AGE_RANGES);

    const { ventasRows, leadsRows } = await this.repo.findAgentesRaw({
      from: f.from,
      to: f.to,
      canal,
      sex,
      ageRange,
    });

    return {
      ventas_por_vendedor: ventasRows.map((r) => ({
        user_id: r.user_id,
        nombre: nombreCompleto(r.nombre, r.apellido),
        count: Number(r.count),
      })),
      leads_por_agente: leadsRows.map((r) => ({
        user_id: r.user_id,
        nombre: nombreCompleto(r.nombre, r.apellido),
        count: Number(r.count),
      })),
    };
  }

  async getAvailability(from: Date, to: Date): Promise<AvailabilityResult> {
    const { simplificaRows, precheckRows } =
      await this.repo.findAvailabilityRaw(from, to);

    const simplifica = simplificaRows[0];
    const precheck = precheckRows[0];
    const toNum = (v: string | null) => Number(v ?? 0);
    const simplificaTotal = toNum(simplifica?.total);
    const precheckTotal = toNum(precheck?.total);
    const simplificaValue = {
      ok: toNum(simplifica?.ok_count),
      fail: toNum(simplifica?.fail_count),
      total: simplificaTotal,
      ok_pct:
        simplificaTotal > 0
          ? Math.round((toNum(simplifica?.ok_count) / simplificaTotal) * 100)
          : 0,
    };

    return {
      simplifica: simplificaValue,
      precheck: {
        ok: toNum(precheck?.ok_count),
        fail: toNum(precheck?.fail_count),
        total: precheckTotal,
        ok_pct:
          precheckTotal > 0
            ? Math.round((toNum(precheck?.ok_count) / precheckTotal) * 100)
            : 0,
      },
    };
  }
}
