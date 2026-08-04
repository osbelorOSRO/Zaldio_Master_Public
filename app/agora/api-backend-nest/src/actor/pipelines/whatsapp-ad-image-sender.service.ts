import { createHash, randomUUID } from 'crypto';
import { rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { extname, join } from 'path';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { IncomingLeadRepository } from './repositories/incoming-lead.repository';
import {
  IWhatsappAdImageSyncGateway,
  WHATSAPP_AD_IMAGE_SYNC_GATEWAY,
} from './interfaces/whatsapp-ad-image-sync-gateway.interface';
import {
  IMinioGateway,
  MINIO_GATEWAY,
} from '../../minio/interfaces/minio-gateway.interface';

type ImageSlot = 'original' | 'thumbnail';

@Injectable()
export class WhatsappAdImageSyncGateway implements IWhatsappAdImageSyncGateway {
  private readonly logger = new Logger(WhatsappAdImageSyncGateway.name);

  constructor(
    private readonly leads: IncomingLeadRepository,
    @Inject(MINIO_GATEWAY) private readonly minio: IMinioGateway,
  ) {}

  async syncImages(input: {
    sourceId: string;
    originalImageUrl: string | null;
    thumbnailUrl: string | null;
  }): Promise<void> {
    const { sourceId } = input;
    const sameSourceImage =
      Boolean(input.originalImageUrl) &&
      Boolean(input.thumbnailUrl) &&
      input.originalImageUrl === input.thumbnailUrl;

    try {
      const existing = await this.leads.findLatestWhatsappAdImageUrls(sourceId);
      const uploadedBySource = new Map<string, string>();

      const durableOriginal = await this.resolveDurableImageUrl(
        sourceId,
        'original',
        input.originalImageUrl,
        existing.originalImageUrl,
        uploadedBySource,
      );
      const durableThumbnail = await this.resolveDurableImageUrl(
        sourceId,
        'thumbnail',
        input.thumbnailUrl,
        existing.thumbnailUrl,
        uploadedBySource,
      );

      const nextOriginal =
        durableOriginal ??
        (this.isManagedMediaUrl(existing.originalImageUrl || '')
          ? existing.originalImageUrl
          : null);
      const nextThumbnail =
        durableThumbnail ??
        (this.isManagedMediaUrl(existing.thumbnailUrl || '')
          ? existing.thumbnailUrl
          : null);

      if (!nextOriginal && !nextThumbnail) return;

      await this.leads.replaceWhatsappAdImageUrls(sourceId, {
        originalImageUrl:
          nextOriginal ??
          (nextThumbnail && sameSourceImage ? nextThumbnail : null),
        thumbnailUrl:
          nextThumbnail ??
          (nextOriginal && sameSourceImage ? nextOriginal : null),
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'unknown whatsapp ad image sync error';
      this.logger.warn(
        `FLOW[WHATSAPP_AD_IMAGE] sync_failed sourceId=${sourceId} error=${message}`,
      );
    }
  }

  private async resolveDurableImageUrl(
    sourceId: string,
    slot: ImageSlot,
    candidateUrl: string | null,
    existingUrl: string | null,
    uploadedBySource: Map<string, string>,
  ): Promise<string | null> {
    if (candidateUrl && this.isManagedMediaUrl(candidateUrl))
      return candidateUrl;
    if (existingUrl && this.isManagedMediaUrl(existingUrl)) return existingUrl;

    const sourceUrl = candidateUrl || existingUrl;
    if (!sourceUrl || this.isManagedMediaUrl(sourceUrl)) return null;

    const cached = uploadedBySource.get(sourceUrl);
    if (cached) return cached;

    const durableUrl = await this.downloadAndUploadAdImage(
      sourceId,
      slot,
      sourceUrl,
    );
    if (durableUrl) uploadedBySource.set(sourceUrl, durableUrl);
    return durableUrl;
  }

  private async downloadAndUploadAdImage(
    sourceId: string,
    slot: ImageSlot,
    sourceUrl: string,
  ): Promise<string | null> {
    let tmpPath: string | null = null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    try {
      const response = await fetch(sourceUrl, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!response.ok) {
        this.logger.warn(
          `FLOW[WHATSAPP_AD_IMAGE] download_failed sourceId=${sourceId} slot=${slot} status=${response.status}`,
        );
        return null;
      }

      const contentType = response.headers.get('content-type');
      const imageMeta = this.resolveImageMeta(sourceUrl, contentType);
      if (!imageMeta) {
        this.logger.warn(
          `FLOW[WHATSAPP_AD_IMAGE] unsupported_image sourceId=${sourceId} slot=${slot} contentType=${contentType || 'unknown'}`,
        );
        return null;
      }

      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length === 0) {
        this.logger.warn(
          `FLOW[WHATSAPP_AD_IMAGE] empty_image sourceId=${sourceId} slot=${slot}`,
        );
        return null;
      }

      const digest = createHash('sha256')
        .update(sourceUrl)
        .digest('hex')
        .slice(0, 16);
      const filename = `ads/whatsapp/${sourceId}-${slot}-${digest}.${imageMeta.extension}`;
      tmpPath = join(
        tmpdir(),
        `whatsapp-ad-${sourceId}-${slot}-${randomUUID()}.${imageMeta.extension}`,
      );
      await writeFile(tmpPath, bytes);

      return await this.minio.uploadFile(tmpPath, filename, imageMeta.mimeType);
    } finally {
      clearTimeout(timeout);
      if (tmpPath) {
        await rm(tmpPath, { force: true }).catch(() => undefined);
      }
    }
  }

  private resolveImageMeta(
    sourceUrl: string,
    contentType: string | null,
  ): { mimeType: string; extension: string } | null {
    const normalizedType = String(contentType || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const byMime = this.mapImageMime(normalizedType);
    if (byMime) return byMime;

    const extension = extname(this.safePathname(sourceUrl))
      .replace('.', '')
      .toLowerCase();
    switch (extension) {
      case 'jpg':
      case 'jpeg':
        return { mimeType: 'image/jpeg', extension: 'jpg' };
      case 'png':
        return { mimeType: 'image/png', extension: 'png' };
      case 'webp':
        return { mimeType: 'image/webp', extension: 'webp' };
      case 'gif':
        return { mimeType: 'image/gif', extension: 'gif' };
      case 'avif':
        return { mimeType: 'image/avif', extension: 'avif' };
      default:
        return null;
    }
  }

  private mapImageMime(
    mimeType: string,
  ): { mimeType: string; extension: string } | null {
    switch (mimeType) {
      case 'image/jpeg':
        return { mimeType, extension: 'jpg' };
      case 'image/png':
        return { mimeType, extension: 'png' };
      case 'image/webp':
        return { mimeType, extension: 'webp' };
      case 'image/gif':
        return { mimeType, extension: 'gif' };
      case 'image/avif':
        return { mimeType, extension: 'avif' };
      default:
        return null;
    }
  }

  private safePathname(sourceUrl: string): string {
    try {
      return new URL(sourceUrl).pathname;
    } catch {
      return sourceUrl;
    }
  }

  private isManagedMediaUrl(url: string): boolean {
    const base = String(process.env.MEDIA_BASE_URL || '').replace(/\/+$/, '');
    if (!base) return false;
    return String(url).startsWith(`${base}/`);
  }
}

export const WhatsappAdImageSyncGatewayProvider = {
  provide: WHATSAPP_AD_IMAGE_SYNC_GATEWAY,
  useClass: WhatsappAdImageSyncGateway,
};
