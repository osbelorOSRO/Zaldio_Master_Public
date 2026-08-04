import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  parseDate,
  formatReportResponse,
  ReportResult,
} from './report-formatter';
import { ReportsRepository } from './repositories/reports.repository';

// meta_inbox_contacts no tiene session_id para unir con la vista lead_trazabilidad;
// object_type mapea 1:1 al canal canónico (verificado contra datos reales), misma
// taxonomía que la vista. Ver docs-internal/activos/PLAN_TRAZABILIDAD_CANAL_ANUNCIO.md
function canalFromObjectType(objectType: string | null): string {
  switch (objectType) {
    case 'WHATSAPP':
      return 'WHATSAPP';
    case 'FACEBOOK':
      return 'MARKETPLACE';
    case 'INSTAGRAM':
      return 'INSTAGRAM';
    default:
      return 'FANPAGE';
  }
}

@Injectable()
export class ReportsService {
  constructor(private readonly repo: ReportsRepository) {}

  catalogo() {
    return [
      {
        id: 'procesos',
        nombre: 'Consulta de eventos de threads',
        formatos: ['json', 'csv'],
        filtros: [
          'desde',
          'hasta',
          'session_id',
          'actor_external_id',
          'object_type',
          'event_type',
          'event_source',
          'direction',
          'provider',
        ],
      },
      {
        id: 'precios-planes',
        nombre: 'Consulta de precios de planes',
        formatos: ['json', 'csv'],
        filtros: ['codigo', 'tipo', 'nombre'],
      },
      {
        id: 'clientes-info',
        nombre: 'Agenda de contactos conversacionales',
        formatos: ['json', 'csv'],
        filtros: ['desde', 'hasta', 'rut', 'fono', 'nombre', 'object_type'],
      },
      {
        id: 'analisis-ventas',
        nombre: 'Análisis de ventas (leads)',
        formatos: ['json', 'csv'],
        filtros: [
          'desde',
          'hasta',
          'canal',
          'lead_type',
          'resultado',
          'motivo_perdida',
        ],
      },
    ];
  }

  async procesos(q: Record<string, string>): Promise<ReportResult> {
    const desde = parseDate(q.desde);
    const hasta = parseDate(q.hasta);
    if ((q.desde && !desde) || (q.hasta && !hasta))
      throw new BadRequestException('Parámetros de fecha inválidos');

    const where: Prisma.thread_eventsWhereInput = {};
    if (desde || hasta) {
      where.occurred_at = {
        ...(desde ? { gte: desde } : {}),
        ...(hasta ? { lte: hasta } : {}),
      };
    }
    if (q.session_id) where.session_id = q.session_id;
    if (q.actor_external_id) where.actor_external_id = q.actor_external_id;
    if (q.object_type) where.object_type = q.object_type.toUpperCase();
    if (q.event_type) where.event_type = q.event_type.toUpperCase();
    if (q.event_source) where.event_source = q.event_source.toUpperCase();
    if (q.direction) where.direction = q.direction.toUpperCase();
    if (q.provider) where.provider = q.provider.toUpperCase();

    const events = await this.repo.findThreadEvents(where);
    const sessionIds = Array.from(new Set(events.map((e) => e.session_id)));
    const actorPairs = Array.from(
      new Map(
        events.map((e) => [`${e.actor_external_id}::${e.object_type}`, e]),
      ).values(),
    );

    const [threads, contacts] = await Promise.all([
      this.repo.findThreadsBySessionIds(sessionIds),
      this.repo.findContactsByActorPairs(
        actorPairs.map((e) => ({
          actor_external_id: e.actor_external_id,
          object_type: e.object_type,
        })),
      ),
    ]);

    const threadMap = new Map(threads.map((t) => [t.session_id, t]));
    const contactMap = new Map(
      contacts.map((c) => [`${c.actor_external_id}::${c.object_type}`, c]),
    );

    const rows = events.map((event) => {
      const thread = threadMap.get(event.session_id);
      const contact = contactMap.get(
        `${event.actor_external_id}::${event.object_type}`,
      );
      return {
        id: event.id,
        session_id: event.session_id,
        actor_external_id: event.actor_external_id,
        object_type: event.object_type,
        actor_nombre: contact?.display_name ?? 'Nuevo',
        actor_fono: contact?.phone ?? null,
        event_type: event.event_type,
        event_source: event.event_source,
        direction: event.direction,
        provider: event.provider,
        source_channel: event.source_channel,
        from_value: event.from_value,
        to_value: event.to_value,
        username: event.username,
        external_event_id: event.external_event_id,
        message_external_id: event.message_external_id,
        thread_status_actual: thread?.thread_status ?? null,
        attention_mode_actual: thread?.attention_mode ?? null,
        thread_stage_actual: thread?.thread_stage ?? null,
        metadata: event.metadata,
        occurred_at: event.occurred_at.toISOString(),
      };
    });

    return {
      format: q.format === 'csv' ? 'csv' : 'json',
      filename: 'reporte_threads_eventos',
      rows,
    };
  }

  async preciosPlanes(q: Record<string, string>): Promise<ReportResult> {
    const rows = await this.repo.findPreciosPlanes({
      codigo: q.codigo ? String(q.codigo) : undefined,
      tipo: q.tipo ? String(q.tipo) : undefined,
      nombre: q.nombre ? String(q.nombre) : undefined,
    });

    return {
      format: q.format === 'csv' ? 'csv' : 'json',
      filename: 'reporte_precios_planes',
      rows: rows.map((row) => ({
        codigo: row.codigo,
        nombre: row.nombre ?? null,
        tipo: row.tipo ?? null,
        descripcion: row.descripcion ?? null,
        lineas: row.lineas ?? null,
        precio_base: row.precio_base ? Number(row.precio_base) : null,
        precio_normal: row.precio_normal ?? null,
        aplica_alta: row.aplica_alta ?? false,
        aplica_salta: row.aplica_salta ?? false,
        aplica_post_a_post: row.aplica_post_a_post ?? false,
        aplica_pre_a_post: row.aplica_pre_a_post ?? false,
        url_archivo: row.url_archivo ?? null,
      })),
    };
  }

  async clientesInfo(q: Record<string, string>): Promise<ReportResult> {
    const desde = parseDate(q.desde);
    const hasta = parseDate(q.hasta);
    if ((q.desde && !desde) || (q.hasta && !hasta))
      throw new BadRequestException('Parámetros de fecha inválidos');

    const rows = await this.repo.findContactsForReport({
      desde,
      hasta,
      rut: q.rut ? String(q.rut) : undefined,
      fono: q.fono ? String(q.fono) : undefined,
      objectType: q.object_type
        ? String(q.object_type).toUpperCase()
        : undefined,
      nombre: q.nombre ? String(q.nombre) : undefined,
    });

    return {
      format: q.format === 'csv' ? 'csv' : 'json',
      filename: 'reporte_agenda_contactos',
      rows: rows.map((row) => ({
        id: row.id,
        actor_external_id: row.actor_external_id,
        object_type: row.object_type,
        canal: canalFromObjectType(row.object_type),
        rut: row.rut ?? null,
        nombre: row.display_name,
        first_name: row.first_name ?? null,
        last_name: row.last_name ?? null,
        email: row.email ?? null,
        direccion: row.address ?? null,
        comuna: row.city ?? null,
        region: row.region ?? null,
        fono: row.phone ?? null,
        notes: row.notes ?? null,
        metadata: row.metadata,
        fecha_registro: row.created_at?.toISOString() ?? null,
        fecha_actualizacion: row.updated_at?.toISOString() ?? null,
      })),
    };
  }

  async analisisVentas(q: Record<string, string>): Promise<ReportResult> {
    const desde = parseDate(q.desde);
    const hasta = parseDate(q.hasta);
    if ((q.desde && !desde) || (q.hasta && !hasta))
      throw new BadRequestException('Parámetros de fecha inválidos');

    const clauses: string[] = [];
    const params: unknown[] = [];

    if (desde) {
      params.push(desde);
      clauses.push(`lsa.created_at >= $${params.length}`);
    }
    if (hasta) {
      params.push(hasta);
      clauses.push(`lsa.created_at <= $${params.length}`);
    }
    if (q.canal) {
      params.push(String(q.canal).toUpperCase());
      clauses.push(`lt.canal = $${params.length}`);
    }
    if (q.lead_type) {
      params.push(String(q.lead_type).toUpperCase());
      clauses.push(`lsa.lead_type::text = $${params.length}`);
    }
    if (q.resultado) {
      params.push(String(q.resultado).toUpperCase());
      clauses.push(`lsa.result::text = $${params.length}`);
    }
    if (q.motivo_perdida) {
      params.push(String(q.motivo_perdida));
      clauses.push(`lsa.loss_reason = $${params.length}`);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

    const rows = await this.repo.findAnalisisVentasRaw(where, params);

    return {
      format: q.format === 'csv' ? 'csv' : 'json',
      filename: 'reporte_analisis_ventas',
      rows,
    };
  }

  formatResponse(result: ReportResult): {
    headers?: Record<string, string>;
    body: any;
  } {
    return formatReportResponse(result);
  }
}
