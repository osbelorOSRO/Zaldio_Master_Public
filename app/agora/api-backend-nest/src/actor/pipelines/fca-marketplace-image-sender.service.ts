import { createHash, randomUUID } from 'crypto';
import { rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { extname, join } from 'path';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { IncomingLeadRepository } from './repositories/incoming-lead.repository';
import {
  IFcaMarketplaceImageSyncGateway,
  FCA_MARKETPLACE_IMAGE_SYNC_GATEWAY,
} from './interfaces/fca-marketplace-image-sync-gateway.interface';
import {
  IMinioGateway,
  MINIO_GATEWAY,
} from '../../minio/interfaces/minio-gateway.interface';

@Injectable()
export class FcaMarketplaceImageSyncGateway implements IFcaMarketplaceImageSyncGateway {
  private readonly logger = new Logger(FcaMarketplaceImageSyncGateway.name);

  constructor(
    private readonly leads: IncomingLeadRepository,
    @Inject(MINIO_GATEWAY) private readonly minio: IMinioGateway,
  ) {}

  async syncImage(sourceId: string, imageUrl: string): Promise<void> {
    try {
      const existingUrl =
        await this.leads.findLatestFcaMarketplaceImageUrl(sourceId);
      if (existingUrl && this.isManagedMediaUrl(existingUrl)) {
        await this.leads.replaceFcaMarketplaceImageUrl(sourceId, existingUrl);
        await this.leads.syncThreadMarketplaceImageUrl(sourceId, existingUrl);
        return;
      }

      if (this.isManagedMediaUrl(imageUrl)) return;

      const durableUrl = await this.downloadAndUploadMarketplaceImage(
        sourceId,
        imageUrl,
      );
      if (!durableUrl) return;

      await this.leads.replaceFcaMarketplaceImageUrl(sourceId, durableUrl);
      await this.leads.syncThreadMarketplaceImageUrl(sourceId, durableUrl);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'unknown marketplace image sync error';
      this.logger.warn(
        `FLOW[MARKETPLACE_IMAGE] sync_failed sourceId=${sourceId} error=${message}`,
      );
    }
  }

  private async downloadAndUploadMarketplaceImage(
    sourceId: string,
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
          `FLOW[MARKETPLACE_IMAGE] download_failed sourceId=${sourceId} status=${response.status}`,
        );
        return null;
      }

      const contentType = response.headers.get('content-type');
      const imageMeta = this.resolveMarketplaceImageMeta(
        sourceUrl,
        contentType,
      );
      if (!imageMeta) {
        this.logger.warn(
          `FLOW[MARKETPLACE_IMAGE] unsupported_image sourceId=${sourceId} contentType=${contentType || 'unknown'}`,
        );
        return null;
      }

      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length === 0) {
        this.logger.warn(
          `FLOW[MARKETPLACE_IMAGE] empty_image sourceId=${sourceId}`,
        );
        return null;
      }

      const digest = createHash('sha256')
        .update(sourceUrl)
        .digest('hex')
        .slice(0, 16);
      const filename = `marketplace/fca/${sourceId}-${digest}.${imageMeta.extension}`;
      tmpPath = join(
        tmpdir(),
        `marketplace-${sourceId}-${randomUUID()}.${imageMeta.extension}`,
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

  private resolveMarketplaceImageMeta(
    sourceUrl: string,
    contentType: string | null,
  ): { mimeType: string; extension: string } | null {
    const normalizedType = String(contentType || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const byMime = this.mapMarketplaceImageMime(normalizedType);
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

  private mapMarketplaceImageMime(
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

export const FcaMarketplaceImageSyncGatewayProvider = {
  provide: FCA_MARKETPLACE_IMAGE_SYNC_GATEWAY,
  useClass: FcaMarketplaceImageSyncGateway,
};
