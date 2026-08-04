import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';

@Injectable()
export class IncomingLeadRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsertWhatsappAdLead(input: {
    sourceId: string;
    sessionId: string;
    actorExternalId: string;
    pnJid: string | null;
    lidJid: string | null;
    sourceUrl: string | null;
    title: string | null;
    thumbnailUrl: string | null;
    originalImageUrl: string | null;
    firstMessageText: string | null;
    metadata: Record<string, unknown> | undefined;
    client?: PrismaService | Prisma.TransactionClient;
  }): Promise<void> {
    const client = input.client ?? this.prisma;
    await client.$executeRawUnsafe(
      `INSERT INTO wa_ad_leads (
        source_id, session_id, actor_external_id, pn_jid, lid_jid,
        source_url, title, thumbnail_url, original_image_url,
        first_message_text, metadata, first_seen_at, last_seen_at, seen_count
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11::jsonb, now(), now(), 1
      )
      ON CONFLICT (source_id, session_id)
      DO UPDATE SET
        actor_external_id = COALESCE(wa_ad_leads.actor_external_id, EXCLUDED.actor_external_id),
        pn_jid = COALESCE(wa_ad_leads.pn_jid, EXCLUDED.pn_jid),
        lid_jid = COALESCE(wa_ad_leads.lid_jid, EXCLUDED.lid_jid),
        source_url = COALESCE(wa_ad_leads.source_url, EXCLUDED.source_url),
        title = COALESCE(wa_ad_leads.title, EXCLUDED.title),
        thumbnail_url = COALESCE(wa_ad_leads.thumbnail_url, EXCLUDED.thumbnail_url),
        original_image_url = COALESCE(wa_ad_leads.original_image_url, EXCLUDED.original_image_url),
        last_seen_at = now(),
        seen_count = wa_ad_leads.seen_count + 1,
        metadata = COALESCE(wa_ad_leads.metadata, '{}'::jsonb) || EXCLUDED.metadata`,
      input.sourceId,
      input.sessionId,
      input.actorExternalId,
      input.pnJid,
      input.lidJid,
      input.sourceUrl,
      input.title,
      input.thumbnailUrl,
      input.originalImageUrl,
      input.firstMessageText,
      JSON.stringify(input.metadata || {}),
    );
  }

  async upsertFcaMarketplaceLead(input: {
    sourceId: string;
    sessionId: string;
    actorExternalId: string;
    sourceUrl: string | null;
    title: string | null;
    description: string | null;
    imageUrl: string | null;
    firstMessageText: string | null;
    metadata: Record<string, unknown>;
    client?: PrismaService | Prisma.TransactionClient;
  }): Promise<void> {
    const client = input.client ?? this.prisma;
    await client.$executeRawUnsafe(
      `INSERT INTO fca_marketplace_leads (
        source_id, session_id, actor_external_id,
        source_url, title, description, image_url,
        first_message_text, metadata, first_seen_at, last_seen_at, seen_count
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, now(), now(), 1)
      ON CONFLICT (source_id, session_id)
      DO UPDATE SET
        source_url  = COALESCE(fca_marketplace_leads.source_url, EXCLUDED.source_url),
        title       = COALESCE(fca_marketplace_leads.title, EXCLUDED.title),
        description = COALESCE(fca_marketplace_leads.description, EXCLUDED.description),
        image_url   = COALESCE(fca_marketplace_leads.image_url, EXCLUDED.image_url),
        last_seen_at = now(),
        seen_count  = fca_marketplace_leads.seen_count + 1,
        metadata    = COALESCE(fca_marketplace_leads.metadata, '{}'::jsonb) || EXCLUDED.metadata`,
      input.sourceId,
      input.sessionId,
      input.actorExternalId,
      input.sourceUrl,
      input.title,
      input.description,
      input.imageUrl,
      input.firstMessageText,
      JSON.stringify(input.metadata),
    );
  }

  async findLatestFcaMarketplaceImageUrl(
    sourceId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<string | null> {
    const rows = await client.$queryRawUnsafe<
      Array<{ imageUrl: string | null }>
    >(
      `SELECT image_url AS "imageUrl"
       FROM fca_marketplace_leads
       WHERE source_id = $1
       ORDER BY last_seen_at DESC
       LIMIT 1`,
      sourceId,
    );
    return rows[0]?.imageUrl ?? null;
  }

  async findLatestWhatsappAdImageUrls(
    sourceId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<{
    thumbnailUrl: string | null;
    originalImageUrl: string | null;
  }> {
    const rows = await client.$queryRawUnsafe<
      Array<{
        thumbnailUrl: string | null;
        originalImageUrl: string | null;
      }>
    >(
      `SELECT thumbnail_url AS "thumbnailUrl",
              original_image_url AS "originalImageUrl"
       FROM wa_ad_leads
       WHERE source_id = $1
       ORDER BY last_seen_at DESC
       LIMIT 1`,
      sourceId,
    );

    return (
      rows[0] || {
        thumbnailUrl: null,
        originalImageUrl: null,
      }
    );
  }

  async replaceFcaMarketplaceImageUrl(
    sourceId: string,
    imageUrl: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE fca_marketplace_leads
       SET image_url = $2
       WHERE source_id = $1`,
      sourceId,
      imageUrl,
    );
  }

  async replaceWhatsappAdImageUrls(
    sourceId: string,
    input: {
      thumbnailUrl?: string | null;
      originalImageUrl?: string | null;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE wa_ad_leads
       SET thumbnail_url = COALESCE($2, thumbnail_url),
           original_image_url = COALESCE($3, original_image_url)
       WHERE source_id = $1`,
      sourceId,
      input.thumbnailUrl ?? null,
      input.originalImageUrl ?? null,
    );
  }

  async syncThreadMarketplaceImageUrl(
    sourceId: string,
    imageUrl: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE threads
       SET metadata = jsonb_set(
         metadata,
         '{marketplace,imageUrl}',
         to_jsonb($1::text),
         true
       ),
       updated_at = now()
       WHERE metadata->'marketplace'->>'sourceId' = $2`,
      imageUrl,
      sourceId,
    );
  }

  async setThreadMarketplaceMetadata(
    sessionId: string,
    marketplace: {
      sourceId: string | null;
      itemUrl: string | null;
      title: string | null;
      description: string | null;
      imageUrl: string | null;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    // Solo escribe si aún no hay contexto de marketplace en el thread
    await client.$executeRawUnsafe(
      `UPDATE threads
       SET metadata = metadata || $1::jsonb, updated_at = now()
       WHERE session_id = $2
         AND (metadata->>'marketplace') IS NULL`,
      JSON.stringify({ marketplace }),
      sessionId,
    );
  }
}
