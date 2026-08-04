import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

export type ThreadIdentityRow = {
  sessionId: string;
  actorExternalId: string;
  objectType: string;
  sourceChannel: string | null;
  threadStatus: string;
  threadStage: string;
  attentionMode: string;
};

export type OfferEventRow = {
  id: string;
  tipo: string;
  codigo: string;
  nombrePlan: string;
  decision: string;
  createdAt: Date;
};

export type CommercialCheckLookupRow = {
  commercialCheckId: string;
  checkType: string;
  status: string | null;
};

@Injectable()
export class SimplificaBootstrapRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findThreadBySessionId(
    sessionId: string,
  ): Promise<ThreadIdentityRow | null> {
    const thread = await this.prisma.threads.findUnique({
      where: { session_id: sessionId },
      select: {
        session_id: true,
        actor_external_id: true,
        object_type: true,
        source_channel: true,
        thread_status: true,
        thread_stage: true,
        attention_mode: true,
      },
    });
    if (!thread) return null;
    return {
      sessionId: thread.session_id,
      actorExternalId: thread.actor_external_id,
      objectType: thread.object_type,
      sourceChannel: thread.source_channel,
      threadStatus: thread.thread_status,
      threadStage: thread.thread_stage,
      attentionMode: thread.attention_mode,
    };
  }

  /**
   * Hash determinista del contenido de `precios_planes` (sección 16.7/16.9:
   * "offerCatalogSnapshot ... no es un número de versión administrado, es
   * un hash del contenido de precios_planes al momento del bootstrap").
   */
  async computeOfferCatalogSnapshot(): Promise<string> {
    const rows = await this.prisma.precios_planes.findMany({
      orderBy: { codigo: 'asc' },
      select: {
        codigo: true,
        tipo: true,
        precio_base: true,
        precio_normal: true,
        lineas: true,
        gigas: true,
        minutos: true,
        aplica_alta: true,
        aplica_salta: true,
        aplica_post_a_post: true,
        aplica_pre_a_post: true,
      },
    });
    const raw = rows
      .map((r) =>
        [
          r.codigo,
          r.tipo ?? '',
          r.precio_base?.toString() ?? '',
          r.precio_normal ?? '',
          r.lineas ?? '',
          r.gigas ?? '',
          r.minutos ?? '',
          r.aplica_alta ?? false,
          r.aplica_salta ?? false,
          r.aplica_post_a_post ?? false,
          r.aplica_pre_a_post ?? false,
        ].join('|'),
      )
      .join('\n');
    return `sha256:${createHash('sha256').update(raw).digest('hex')}`;
  }

  /**
   * Nombre de contacto real para el bootstrap de SIMPLIFICA (2026-08-01,
   * "salida de N8N, datos de contacto y análisis de lead", Frente 3): el
   * handler CREATE_HANDOFF (lado SIMPLIFICA) necesita el `displayName` real
   * para clasificar `sex` vía LLM — sección 16.12 ya reservaba ese campo
   * para resolverse ahí. `'Nuevo'` es el placeholder que
   * `contact.repository.ts`'s `upsertContactFields`/`upsertWhatsappContact`
   * escribe cuando aún no hay nombre real (`COALESCE(NULLIF($x,''), 'Nuevo')`)
   * — se devuelve como `null` para que SIMPLIFICA nunca intente clasificar
   * un placeholder como si fuera un nombre real.
   */
  async findContactDisplayName(
    actorExternalId: string,
    objectType: string,
  ): Promise<string | null> {
    const contact = await this.prisma.meta_inbox_contacts.findUnique({
      where: {
        actor_external_id_object_type: {
          actor_external_id: actorExternalId,
          object_type: objectType,
        },
      },
      select: { display_name: true },
    });
    if (!contact || !contact.display_name || contact.display_name === 'Nuevo') {
      return null;
    }
    return contact.display_name;
  }

  async findLatestOfferEvent(sessionId: string): Promise<OfferEventRow | null> {
    const row = await this.prisma.thread_offer_events.findFirst({
      where: { session_id: sessionId },
      orderBy: { created_at: 'desc' },
      select: {
        id: true,
        tipo: true,
        codigo: true,
        nombre_plan: true,
        decision: true,
        created_at: true,
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      tipo: row.tipo,
      codigo: row.codigo,
      nombrePlan: row.nombre_plan,
      decision: row.decision,
      createdAt: row.created_at,
    };
  }

  /**
   * Consulta explícitamente acotada por session_id además del id (sección
   * 5.4: "las consultas de evaluación siempre se filtran por sessionId" —
   * un hilo nuevo nunca debe poder ver la evaluación de otro hilo del mismo
   * actor, aunque conociera el id).
   */
  async findCommercialCheckById(
    commercialCheckId: string,
    sessionId: string,
  ): Promise<CommercialCheckLookupRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckLookupRow[]>(
      `
      SELECT
        commercial_check_id AS "commercialCheckId",
        check_type AS "checkType",
        status
      FROM commercial_checks
      WHERE commercial_check_id = $1::uuid AND session_id = $2
      LIMIT 1
      `,
      commercialCheckId,
      sessionId,
    );
    return rows[0] ?? null;
  }
}
