import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

export type ThreadIdentityRow = {
  sessionId: string;
  actorExternalId: string;
  metadata: unknown;
};

/** Acceso SQL para resolucion de identidad WhatsApp (thread/contacto/mensaje) y leads publicitarios. */
@Injectable()
export class WhatsappIdentityRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  findThreadIdentityBySession(sessionId: string): Promise<ThreadIdentityRow[]> {
    return this.prisma.$queryRawUnsafe<ThreadIdentityRow[]>(
      `
      SELECT session_id AS "sessionId", actor_external_id AS "actorExternalId", metadata
      FROM threads
      WHERE session_id = $1
        AND object_type = 'WHATSAPP'
      LIMIT 1
    `,
      sessionId,
    );
  }

  findContactByActorOrPhone(
    actorExternalId: string,
    phoneJid: string,
    phone: string,
  ): Promise<Array<any>> {
    return this.prisma.$queryRawUnsafe<Array<any>>(
      `
      SELECT
        actor_external_id AS "actorExternalId",
        phone,
        display_name AS "displayName",
        metadata
      FROM meta_inbox_contacts
      WHERE object_type = 'WHATSAPP'
        AND (
          ($1::text <> '' AND actor_external_id = $1)
          OR ($2::text <> '' AND actor_external_id = $2)
          OR ($3::text <> '' AND phone = $3)
        )
      ORDER BY updated_at DESC
      LIMIT 1
    `,
      actorExternalId,
      phoneJid,
      phone,
    );
  }

  findLatestWhatsappMessageMeta(
    sessionId: string,
    actorExternalId: string,
  ): Promise<Array<any>> {
    return this.prisma.$queryRawUnsafe<Array<any>>(
      `
      SELECT content_json AS "contentJson"
      FROM thread_messages
      WHERE object_type = 'WHATSAPP'
        AND (
          ($1::text <> '' AND session_id = $1)
          OR ($2::text <> '' AND actor_external_id = $2)
        )
        AND content_json ? 'wa'
      ORDER BY occurred_at DESC
      LIMIT 1
    `,
      sessionId,
      actorExternalId,
    );
  }

  updateContactBlockMetadata(
    actorExternalId: string,
    metadataPatchJson: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<Array<{ updatedAt: Date }>> {
    return client.$queryRawUnsafe<Array<{ updatedAt: Date }>>(
      `UPDATE meta_inbox_contacts
       SET metadata = COALESCE(metadata, '{}'::jsonb) ||
         jsonb_build_object(
           'wa',
           COALESCE(metadata->'wa', '{}'::jsonb) || $2::jsonb
         ),
         updated_at = now()
       WHERE actor_external_id = $1 AND object_type = 'WHATSAPP'
       RETURNING updated_at AS "updatedAt"`,
      actorExternalId,
      metadataPatchJson,
    );
  }

  listWaAdLeadStats(sourceId: string, limit: number): Promise<Array<any>> {
    return this.prisma.$queryRawUnsafe<Array<any>>(
      `
      SELECT
        source_id AS "sourceId",
        COUNT(*)::int AS "uniqueSessions",
        COALESCE(SUM(seen_count), 0)::int AS "seenCount",
        MIN(first_seen_at) AS "firstSeenAt",
        MAX(last_seen_at) AS "lastSeenAt",
        (ARRAY_AGG(title ORDER BY last_seen_at DESC))[1] AS title,
        (ARRAY_AGG(source_url ORDER BY last_seen_at DESC))[1] AS "sourceUrl",
        (ARRAY_AGG(thumbnail_url ORDER BY last_seen_at DESC))[1] AS "thumbnailUrl",
        (ARRAY_AGG(original_image_url ORDER BY last_seen_at DESC))[1] AS "originalImageUrl"
      FROM wa_ad_leads
      WHERE ($1::text = '' OR source_id = $1)
      GROUP BY source_id
      ORDER BY MAX(last_seen_at) DESC
      LIMIT ${limit}
    `,
      sourceId,
    );
  }

  listWaAdLeads(sourceId: string): Promise<Array<any>> {
    return this.prisma.$queryRawUnsafe<Array<any>>(
      `
      SELECT
        source_id AS "sourceId",
        session_id AS "sessionId",
        actor_external_id AS "actorExternalId",
        pn_jid AS "pnJid",
        lid_jid AS "lidJid",
        first_message_text AS "firstMessageText",
        first_seen_at AS "firstSeenAt",
        last_seen_at AS "lastSeenAt",
        seen_count AS "seenCount"
      FROM wa_ad_leads
      WHERE ($1::text = '' OR source_id = $1)
      ORDER BY last_seen_at DESC
      LIMIT 5000
    `,
      sourceId,
    );
  }

  listFcaMarketplaceLeadStats(
    sourceId: string,
    limit: number,
  ): Promise<Array<any>> {
    return this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT
         source_id AS "sourceId",
         COUNT(*)::int AS "uniqueSessions",
         COALESCE(SUM(seen_count), 0)::int AS "seenCount",
         MIN(first_seen_at) AS "firstSeenAt",
         MAX(last_seen_at) AS "lastSeenAt",
         (ARRAY_AGG(title        ORDER BY last_seen_at DESC))[1] AS title,
         (ARRAY_AGG(description  ORDER BY last_seen_at DESC))[1] AS description,
         (ARRAY_AGG(source_url   ORDER BY last_seen_at DESC))[1] AS "sourceUrl",
         (ARRAY_AGG(image_url    ORDER BY last_seen_at DESC))[1] AS "imageUrl"
       FROM fca_marketplace_leads
       WHERE ($1::text = '' OR source_id = $1)
       GROUP BY source_id
       ORDER BY MAX(last_seen_at) DESC
       LIMIT ${limit}`,
      sourceId,
    );
  }

  listFcaMarketplaceLeads(sourceId: string): Promise<Array<any>> {
    return this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT
         source_id AS "sourceId",
         session_id AS "sessionId",
         actor_external_id AS "actorExternalId",
         first_message_text AS "firstMessageText",
         first_seen_at AS "firstSeenAt",
         last_seen_at AS "lastSeenAt",
         seen_count AS "seenCount"
       FROM fca_marketplace_leads
       WHERE ($1::text = '' OR source_id = $1)
       ORDER BY last_seen_at DESC
       LIMIT 5000`,
      sourceId,
    );
  }
}
