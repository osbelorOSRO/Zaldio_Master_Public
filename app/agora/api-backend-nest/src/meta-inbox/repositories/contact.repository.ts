import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

export type ContactDirectoryRow = {
  actorExternalId: string;
  objectType: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  rut: string | null;
  address: string | null;
  email: string | null;
  notes: string | null;
  city: string | null;
  region: string | null;
  comuna: string | null;
  metadata: unknown;
  actorScore: string | null;
  actorLifecycleState: string | null;
  actorLifecycleUpdatedAt: Date | null;
  lastThreadSessionId: string | null;
  lastThreadStatus: string | null;
  lastThreadStage: string | null;
  lastAttentionMode: string | null;
  lastMessageText: string | null;
  lastMessageAt: Date | null;
  totalCount: string;
};

/**
 * Acceso SQL a meta_inbox_contacts + directorio agregado (score/lifecycle/ultimo hilo).
 */
@Injectable()
export class ContactRepository {
  constructor(private readonly prisma: PrismaService) {}

  listContacts(params: {
    hasObjectType: boolean;
    objectType: string;
    hasSearch: boolean;
    search: string;
    limit: number;
    offset: number;
  }): Promise<ContactDirectoryRow[]> {
    return this.prisma.$queryRawUnsafe<ContactDirectoryRow[]>(
      `SELECT
        c.actor_external_id AS "actorExternalId",
        c.object_type AS "objectType",
        c.display_name AS "displayName",
        c.first_name AS "firstName",
        c.last_name AS "lastName",
        c.phone AS "phone",
        c.rut AS "rut",
        c.address AS "address",
        c.email AS "email",
        c.notes AS "notes",
        c.city AS "city",
        c.region AS "region",
        c.comuna AS "comuna",
        c.metadata AS "metadata",
        sc.score::text AS "actorScore",
        lc.state::text AS "actorLifecycleState",
        lc.occurred_at AS "actorLifecycleUpdatedAt",
        lt.session_id AS "lastThreadSessionId",
        lt.thread_status AS "lastThreadStatus",
        lt.thread_stage AS "lastThreadStage",
        lt.attention_mode AS "lastAttentionMode",
        lt.last_message_text AS "lastMessageText",
        lt.last_message_at AS "lastMessageAt",
        COUNT(*) OVER()::text AS "totalCount"
       FROM meta_inbox_contacts c
       LEFT JOIN actor_score sc ON sc.actor_external_id = c.actor_external_id
       LEFT JOIN LATERAL (
         SELECT al.state, al.occurred_at
         FROM actor_lifecycle al
         WHERE al.actor_external_id = c.actor_external_id
         ORDER BY al.occurred_at DESC
         LIMIT 1
       ) lc ON true
       LEFT JOIN LATERAL (
         SELECT t.session_id, t.thread_status, t.thread_stage, t.attention_mode, t.last_message_text, t.last_message_at
         FROM threads t
         WHERE t.actor_external_id = c.actor_external_id AND t.object_type = c.object_type
         ORDER BY t.last_message_at DESC NULLS LAST, t.updated_at DESC
         LIMIT 1
       ) lt ON true
       WHERE ($1::boolean = false OR c.object_type = $2)
         AND (
           $3::boolean = false
           OR c.display_name ILIKE '%' || $4 || '%'
           OR c.first_name ILIKE '%' || $4 || '%'
           OR c.last_name ILIKE '%' || $4 || '%'
           OR c.phone ILIKE '%' || $4 || '%'
           OR c.rut ILIKE '%' || $4 || '%'
           OR c.email ILIKE '%' || $4 || '%'
           OR c.city ILIKE '%' || $4 || '%'
           OR c.region ILIKE '%' || $4 || '%'
           OR c.actor_external_id ILIKE '%' || $4 || '%'
         )
       ORDER BY lt.last_message_at DESC NULLS LAST, c.updated_at DESC, c.display_name ASC
       LIMIT ${params.limit}
       OFFSET ${params.offset}`,
      params.hasObjectType,
      params.objectType,
      params.hasSearch,
      params.search,
    );
  }

  async upsertWhatsappContact(input: {
    actorExternalId: string;
    displayName: string;
    phone: string;
    firstName: string | null;
    lastName: string | null;
    rut: string | null;
    address: string | null;
    email: string | null;
    notes: string | null;
    city: string | null;
    region: string | null;
    metadataJson: string;
  }): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO meta_inbox_contacts(
        actor_external_id, object_type, display_name, first_name, last_name, phone,
        rut, address, email, notes, city, region, metadata, updated_at
      )
      VALUES (
        $1, 'WHATSAPP', COALESCE(NULLIF($2,''), $3), NULLIF($4,''), NULLIF($5,''),
        $3, NULLIF($6,''), NULLIF($7,''), NULLIF($8,''), NULLIF($9,''),
        NULLIF($10,''), NULLIF($11,''), $12::jsonb, now()
      )
      ON CONFLICT (actor_external_id, object_type)
      DO UPDATE SET
        display_name = COALESCE(NULLIF(EXCLUDED.display_name,''), meta_inbox_contacts.display_name),
        first_name = COALESCE(EXCLUDED.first_name, meta_inbox_contacts.first_name),
        last_name = COALESCE(EXCLUDED.last_name, meta_inbox_contacts.last_name),
        phone = COALESCE(EXCLUDED.phone, meta_inbox_contacts.phone),
        rut = COALESCE(EXCLUDED.rut, meta_inbox_contacts.rut),
        address = COALESCE(EXCLUDED.address, meta_inbox_contacts.address),
        email = COALESCE(EXCLUDED.email, meta_inbox_contacts.email),
        notes = COALESCE(EXCLUDED.notes, meta_inbox_contacts.notes),
        city = COALESCE(EXCLUDED.city, meta_inbox_contacts.city),
        region = COALESCE(EXCLUDED.region, meta_inbox_contacts.region),
        metadata = meta_inbox_contacts.metadata || EXCLUDED.metadata,
        updated_at = now()`,
      input.actorExternalId,
      input.displayName,
      input.phone,
      input.firstName,
      input.lastName,
      input.rut,
      input.address,
      input.email,
      input.notes,
      input.city,
      input.region,
      input.metadataJson,
    );
  }

  async upsertContactFields(input: {
    actorExternalId: string;
    objectType: string;
    displayName: string | null;
    firstName: string | null;
    lastName: string | null;
    phone: string | null;
    rut: string | null;
    address: string | null;
    email: string | null;
    notes: string | null;
    city: string | null;
    region: string | null;
    comuna: string | null;
  }): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO meta_inbox_contacts(
        actor_external_id, object_type, display_name, first_name, last_name, phone,
        rut, address, email, notes, city, region, comuna, updated_at
      )
      VALUES (
        $1, $2, COALESCE(NULLIF($3,''), 'Nuevo'), NULLIF($4,''), NULLIF($5,''),
        NULLIF($6,''), NULLIF($7,''), NULLIF($8,''), NULLIF($9,''), NULLIF($10,''),
        NULLIF($11,''), NULLIF($12,''), NULLIF($13,''), now()
      )
      ON CONFLICT (actor_external_id, object_type)
      DO UPDATE SET
        display_name = COALESCE(NULLIF(EXCLUDED.display_name,''), meta_inbox_contacts.display_name),
        first_name = COALESCE(EXCLUDED.first_name, meta_inbox_contacts.first_name),
        last_name = COALESCE(EXCLUDED.last_name, meta_inbox_contacts.last_name),
        phone = COALESCE(EXCLUDED.phone, meta_inbox_contacts.phone),
        rut = COALESCE(EXCLUDED.rut, meta_inbox_contacts.rut),
        address = COALESCE(EXCLUDED.address, meta_inbox_contacts.address),
        email = COALESCE(EXCLUDED.email, meta_inbox_contacts.email),
        notes = COALESCE(EXCLUDED.notes, meta_inbox_contacts.notes),
        city = COALESCE(EXCLUDED.city, meta_inbox_contacts.city),
        region = COALESCE(EXCLUDED.region, meta_inbox_contacts.region),
        comuna = COALESCE(EXCLUDED.comuna, meta_inbox_contacts.comuna),
        updated_at = now()`,
      input.actorExternalId,
      input.objectType,
      input.displayName,
      input.firstName,
      input.lastName,
      input.phone,
      input.rut,
      input.address,
      input.email,
      input.notes,
      input.city,
      input.region,
      input.comuna,
    );
  }

  /**
   * Frente 2 de "salida de N8N, datos de contacto y análisis de lead"
   * (2026-08-01, Zaldio_Master/simplifica/alcance_salida_n8n_contacto_lead_v1.md):
   * completa el contacto con datos reales de `retrieveSubscriber` (APIX)
   * cuando se evalúa un RUT — pero SOLO la primera vez. El RUT es el gate
   * único (confirmado por el usuario, corrige un bug recurrente del sistema
   * actual donde una segunda evaluación del mismo RUT borraba los datos ya
   * guardados): si `rut` ya está escrito, esta llamada no toca NINGÚN
   * campo, sin importar qué traiga la evaluación. `ON CONFLICT ... DO
   * UPDATE ... WHERE meta_inbox_contacts.rut IS NULL` hace esto atómico —
   * un solo statement, sin lectura previa ni condición de carrera.
   */
  async applySubscriberInfoIfRutMissing(input: {
    actorExternalId: string;
    objectType: string;
    displayName: string | null;
    firstName: string | null;
    lastName: string | null;
    rut: string;
    address: string | null;
    comuna: string | null;
    region: string | null;
    email: string | null;
    note: string;
  }): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO meta_inbox_contacts(
        actor_external_id, object_type, display_name, first_name, last_name,
        rut, address, comuna, region, email, notes, updated_at
      )
      VALUES (
        $1, $2, COALESCE(NULLIF($3,''), 'Nuevo'), NULLIF($4,''), NULLIF($5,''),
        $6, NULLIF($7,''), NULLIF($8,''), NULLIF($9,''), NULLIF($10,''), $11, now()
      )
      ON CONFLICT (actor_external_id, object_type)
      DO UPDATE SET
        display_name = COALESCE(NULLIF(EXCLUDED.display_name,''), meta_inbox_contacts.display_name),
        first_name = COALESCE(EXCLUDED.first_name, meta_inbox_contacts.first_name),
        last_name = COALESCE(EXCLUDED.last_name, meta_inbox_contacts.last_name),
        rut = EXCLUDED.rut,
        address = COALESCE(EXCLUDED.address, meta_inbox_contacts.address),
        comuna = COALESCE(EXCLUDED.comuna, meta_inbox_contacts.comuna),
        region = COALESCE(EXCLUDED.region, meta_inbox_contacts.region),
        email = COALESCE(EXCLUDED.email, meta_inbox_contacts.email),
        notes = CASE
          WHEN COALESCE(meta_inbox_contacts.notes, '') = '' THEN EXCLUDED.notes
          ELSE meta_inbox_contacts.notes || E'\\n' || EXCLUDED.notes
        END,
        updated_at = now()
      WHERE meta_inbox_contacts.rut IS NULL`,
      input.actorExternalId,
      input.objectType,
      input.displayName,
      input.firstName,
      input.lastName,
      input.rut,
      input.address,
      input.comuna,
      input.region,
      input.email,
      input.note,
    );
  }
}
