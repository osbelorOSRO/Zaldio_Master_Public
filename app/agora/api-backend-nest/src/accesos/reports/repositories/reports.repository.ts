import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';

const TIMEZONE = 'America/Santiago';

@Injectable()
export class ReportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findThreadEvents(where: Prisma.thread_eventsWhereInput) {
    return this.prisma.thread_events.findMany({
      where,
      orderBy: { occurred_at: 'desc' },
      take: 5000,
    });
  }

  findThreadsBySessionIds(sessionIds: string[]) {
    if (!sessionIds.length) return Promise.resolve([]);
    return this.prisma.threads.findMany({
      where: { session_id: { in: sessionIds } },
    });
  }

  findContactsByActorPairs(
    pairs: Array<{ actor_external_id: string; object_type: string }>,
  ) {
    if (!pairs.length) return Promise.resolve([]);
    return this.prisma.meta_inbox_contacts.findMany({
      where: { OR: pairs },
    });
  }

  findPreciosPlanes(filter: {
    codigo?: string;
    tipo?: string;
    nombre?: string;
  }) {
    return this.prisma.precios_planes.findMany({
      where: {
        ...(filter.codigo ? { codigo: filter.codigo } : {}),
        ...(filter.tipo ? { tipo: filter.tipo } : {}),
        ...(filter.nombre
          ? { nombre: { contains: filter.nombre, mode: 'insensitive' } }
          : {}),
      },
      orderBy: { codigo: 'asc' },
    });
  }

  findContactsForReport(filter: {
    desde?: Date | null;
    hasta?: Date | null;
    rut?: string;
    fono?: string;
    objectType?: string;
    nombre?: string;
  }) {
    return this.prisma.meta_inbox_contacts.findMany({
      where: {
        ...(filter.desde || filter.hasta
          ? {
              created_at: {
                ...(filter.desde ? { gte: filter.desde } : {}),
                ...(filter.hasta ? { lte: filter.hasta } : {}),
              },
            }
          : {}),
        ...(filter.rut ? { rut: filter.rut } : {}),
        ...(filter.fono ? { phone: filter.fono } : {}),
        ...(filter.objectType ? { object_type: filter.objectType } : {}),
        ...(filter.nombre
          ? { display_name: { contains: filter.nombre, mode: 'insensitive' } }
          : {}),
      },
      orderBy: { created_at: 'desc' },
    });
  }

  findAnalisisVentasRaw(whereClause: string, params: unknown[]) {
    return this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT
        to_char(lsa.created_at AT TIME ZONE '${TIMEZONE}', 'DD/MM/YYYY HH24:MI') AS fecha_registro,
        lt.canal                                                                    AS canal,
        lt.tiene_anuncio                                                            AS tiene_anuncio,
        lt.anuncio_titulo                                                           AS anuncio_titulo,
        COALESCE(c.display_name, 'Sin nombre')                                     AS contacto,
        c.phone                                                                     AS telefono,
        c.rut                                                                       AS rut,
        lsa.lead_type::text                                                         AS tipo_lead,
        lsa.age_range::text                                                         AS rango_edad,
        lsa.sex::text                                                               AS sexo,
        lsa.customer_type                                                           AS tipo_cliente,
        lsa.purchase_intent                                                         AS intencion,
        lsa.result::text                                                            AS resultado,
        lsa.plan_contracted                                                         AS plan_contratado,
        lsa.sale_type                                                               AS modalidad,
        lsa.loss_reason                                                             AS motivo_perdida,
        (lt.venta_id IS NOT NULL)                                                   AS tiene_venta,
        CASE WHEN vendedor.id IS NOT NULL
             THEN TRIM(CONCAT(COALESCE(vendedor.nombre, ''), ' ', COALESCE(vendedor.apellido, '')))
             ELSE NULL END                                                          AS vendedor,
        array_to_string(lsa.verbalization_tags, ', ')                              AS tags_verbalizacion,
        lsa.verbalization_text                                                      AS verbalizacion_textual,
        lsa.session_id
       FROM lead_sales_analysis lsa
       JOIN threads t ON t.session_id = lsa.session_id
       JOIN lead_trazabilidad lt ON lt.session_id = lsa.session_id
       LEFT JOIN meta_inbox_contacts c
         ON c.actor_external_id = t.actor_external_id AND c.object_type = t.object_type
       LEFT JOIN usuarios vendedor ON vendedor.id = lt.vendedor_user_id
       ${whereClause}
       ORDER BY lsa.created_at DESC
       LIMIT 5000`,
      ...params,
    );
  }
}
