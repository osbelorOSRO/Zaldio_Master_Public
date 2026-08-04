import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

export type OfferPlanRow = {
  codigo: string;
  nombre: string;
  precioBase: string | number;
  descripcion: string | null;
  precioNormal: string | number | null;
  urlArchivo: string | null;
  duracionPrecio: string | null;
  gigas: number | null;
  minutos: string | null;
  tieneRedesLibres: boolean | null;
  roaming: string | null;
  // precioUnico (2026-07-31): true = precioBase es el precio permanente,
  // sin duración ni precioNormal — ver su doc comment en schema.prisma.
  precioUnico: boolean;
};

export type OfferPlanCatalogRow = OfferPlanRow & {
  tipo: string | null;
  lineas: number | null;
  aplicaAlta: boolean | null;
  aplicaSalta: boolean | null;
  aplicaPostAPost: boolean | null;
  aplicaPreAPost: boolean | null;
};

export type OfferEventRow = {
  id: string;
  sessionId: string;
  stageActual: string;
  tipo: string;
  codigo: string;
  nombrePlan: string;
  precioBase: string;
  descripcion: string | null;
  precioNormal: string | null;
  urlArchivo: string | null;
  duracionPrecio: string | null;
  gigas: number | null;
  minutos: string | null;
  tieneRedesLibres: boolean | null;
  roaming: string | null;
  // precioUnico (2026-07-31): opcional a propósito — thread_offer_events
  // (la tabla real que respalda este tipo cuando viene de un evento YA
  // persistido) no tiene esta columna todavía; solo offerPlanToEventSnapshot
  // (un snapshot en memoria armado directo desde precios_planes, nunca
  // escrito a esta tabla tal cual) la completa. Alcance acotado a propósito
  // — no se agregó una columna nueva a thread_offer_events en este cambio.
  precioUnico?: boolean | null;
  decision: string;
  createdAt: Date;
  updatedAt: Date | null;
};

const OFFER_EVENT_RETURNING = `
  id,
  session_id AS "sessionId",
  stage_actual AS "stageActual",
  tipo,
  codigo,
  nombre_plan AS "nombrePlan",
  precio_base::text AS "precioBase",
  descripcion,
  precio_normal::text AS "precioNormal",
  url_archivo AS "urlArchivo",
  decision,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

/** Acceso SQL a thread_offer_events (ofertas por sesion) y precios_planes (catalogo). */
@Injectable()
export class OfferContextRepository {
  constructor(private readonly prisma: PrismaService) {}

  async insertOfferEvent(row: {
    sessionId: string;
    stageActual: string;
    tipo: string;
    codigo: string;
    nombrePlan: string;
    precioBase: string | number;
    descripcion: string | null;
    precioNormal: string | number | null;
    urlArchivo: string | null;
    decision: string;
    idempotencyKey?: string | null;
  }): Promise<OfferEventRow> {
    const rows = await this.prisma.$queryRawUnsafe<OfferEventRow[]>(
      `
      INSERT INTO thread_offer_events (
        session_id, stage_actual, tipo, codigo, nombre_plan,
        precio_base, descripcion, precio_normal, url_archivo, decision,
        idempotency_key
      )
      VALUES (
        $1, $2, $3, $4, $5, $6::numeric, $7, $8::numeric, $9, $10,
        NULLIF($11::text, '')
      )
      ON CONFLICT (idempotency_key)
      DO UPDATE SET idempotency_key = thread_offer_events.idempotency_key
      RETURNING${OFFER_EVENT_RETURNING}
    `,
      row.sessionId,
      row.stageActual,
      row.tipo,
      row.codigo,
      row.nombrePlan,
      row.precioBase,
      row.descripcion,
      row.precioNormal,
      row.urlArchivo,
      row.decision,
      row.idempotencyKey ?? null,
    );
    return rows[0];
  }

  async findOfferEventById(id: string): Promise<OfferEventRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<OfferEventRow[]>(
      `
      SELECT${OFFER_EVENT_RETURNING}
      FROM thread_offer_events
      WHERE id = $1
      LIMIT 1
    `,
      id,
    );
    return rows[0] ?? null;
  }

  async updateOfferEvent(
    id: string,
    row: {
      sessionId: string;
      stageActual: string;
      tipo: string;
      codigo: string;
      nombrePlan: string;
      precioBase: string | number;
      descripcion: string | null;
      precioNormal: string | number | null;
      urlArchivo: string | null;
      decision: string;
    },
  ): Promise<OfferEventRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<OfferEventRow[]>(
      `
      UPDATE thread_offer_events
      SET
        session_id = $2, stage_actual = $3, tipo = $4, codigo = $5,
        nombre_plan = $6, precio_base = $7::numeric, descripcion = $8,
        precio_normal = $9::numeric, url_archivo = $10, decision = $11,
        updated_at = now()
      WHERE id = $1
      RETURNING${OFFER_EVENT_RETURNING}
    `,
      id,
      row.sessionId,
      row.stageActual,
      row.tipo,
      row.codigo,
      row.nombrePlan,
      row.precioBase,
      row.descripcion,
      row.precioNormal,
      row.urlArchivo,
      row.decision,
    );
    return rows[0] ?? null;
  }

  listOfferEvents(input: {
    sessionId?: string;
    codigo?: string;
    decision?: string;
    stageActual?: string;
    tipo?: string;
  }): Promise<OfferEventRow[]> {
    return this.prisma.$queryRawUnsafe<OfferEventRow[]>(
      `
      SELECT${OFFER_EVENT_RETURNING}
      FROM thread_offer_events
      WHERE ($1::text IS NULL OR session_id = $1)
        AND ($2::text IS NULL OR codigo = $2)
        AND ($3::text IS NULL OR decision = $3)
        AND ($4::text IS NULL OR stage_actual = $4)
        AND ($5::text IS NULL OR tipo = $5)
      ORDER BY created_at DESC, id DESC
      LIMIT 500
    `,
      input.sessionId ?? null,
      input.codigo ?? null,
      input.decision ?? null,
      input.stageActual ?? null,
      input.tipo ?? null,
    );
  }

  async findOfferPlanByCode(codigo: string): Promise<OfferPlanRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<OfferPlanRow[]>(
      `
      SELECT
        codigo,
        nombre,
        precio_base AS "precioBase",
        descripcion,
        precio_normal AS "precioNormal",
        url_archivo AS "urlArchivo",
        duracion_precio AS "duracionPrecio",
        gigas,
        minutos,
        tiene_redes_libres AS "tieneRedesLibres",
        roaming,
        precio_unico AS "precioUnico"
      FROM precios_planes
      WHERE codigo = $1
      LIMIT 1
    `,
      codigo,
    );
    return rows[0] ?? null;
  }

  listOfferCatalogPlans(): Promise<OfferPlanCatalogRow[]> {
    return this.prisma.$queryRawUnsafe<OfferPlanCatalogRow[]>(
      `
      SELECT
        codigo,
        nombre,
        precio_base AS "precioBase",
        tipo,
        descripcion,
        lineas,
        COALESCE(aplica_alta, false) AS "aplicaAlta",
        COALESCE(aplica_salta, false) AS "aplicaSalta",
        COALESCE(aplica_post_a_post, false) AS "aplicaPostAPost",
        COALESCE(aplica_pre_a_post, false) AS "aplicaPreAPost",
        url_archivo AS "urlArchivo",
        precio_normal AS "precioNormal",
        duracion_precio AS "duracionPrecio",
        gigas,
        minutos,
        tiene_redes_libres AS "tieneRedesLibres",
        roaming,
        precio_unico AS "precioUnico"
      FROM precios_planes
      WHERE activo = true
      ORDER BY precio_normal ASC NULLS LAST, lineas ASC NULLS LAST, codigo ASC
    `,
    );
  }
}
