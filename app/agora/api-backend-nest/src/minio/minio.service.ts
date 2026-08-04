import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
import fs from 'fs';
import { IMinioGateway } from './interfaces/minio-gateway.interface';
import {
  buildTenantObjectKey,
  getCurrentTenantId,
} from '../shared/tenant-context';

@Injectable()
export class MinioService implements OnModuleInit, IMinioGateway {
  private readonly logger = new Logger(MinioService.name);
  private readonly client: Client;
  private readonly bucket: string;
  private readonly publicBase: string;
  private readonly tenantId: string;

  constructor(private readonly config: ConfigService) {
    const endpoint = this.config.get<string>('MINIO_ENDPOINT') || '';
    const port = parseInt(this.config.get<string>('MINIO_PORT') || '9000', 10);
    const useSSL = this.config.get<string>('MINIO_USE_SSL') === 'true';

    this.bucket = this.config.get<string>('MINIO_BUCKET') || 'agora-media';
    this.tenantId = getCurrentTenantId();
    this.publicBase = (
      this.config.get<string>('MEDIA_BASE_URL') || `http://${endpoint}:${port}`
    ).replace(/\/+$/, '');

    this.client = new Client({
      endPoint: endpoint,
      port,
      useSSL,
      accessKey: this.config.get<string>('MINIO_ACCESS_KEY') || '',
      secretKey: this.config.get<string>('MINIO_SECRET_KEY') || '',
    });
  }

  async listBucketFiles(
    bucket: string,
  ): Promise<Array<{ name: string; url: string }>> {
    const exists = await this.client.bucketExists(bucket);
    if (!exists) return [];

    return new Promise((resolve, reject) => {
      const results: Array<{ name: string; url: string }> = [];
      const stream = this.client.listObjects(bucket, '', true);
      stream.on('data', (obj) => {
        if (obj.name) {
          results.push({
            name: obj.name,
            url: `${this.publicBase}/${bucket}/${obj.name}`,
          });
        }
      });
      stream.on('end', () => resolve(results));
      stream.on('error', reject);
    });
  }

  async onModuleInit() {
    try {
      await this.client.bucketExists(this.bucket);
      this.logger.log(`✅ MinIO conectado — bucket: ${this.bucket}`);
    } catch (err: any) {
      this.logger.error(`⚠️ MinIO no disponible: ${err?.message}`);
    }
  }

  uploadFile(
    filePath: string,
    filename: string,
    mimeType: string,
  ): Promise<string> {
    return this.uploadFileToBucket(filePath, filename, mimeType, this.bucket);
  }

  async uploadFileToBucket(
    filePath: string,
    filename: string,
    mimeType: string,
    bucket: string,
  ): Promise<string> {
    const objectKey = buildTenantObjectKey(filename, this.tenantId);
    const exists = await this.client.bucketExists(bucket);
    if (!exists) {
      await this.client.makeBucket(bucket, '');
      this.logger.log(`Bucket ${bucket} creado automáticamente`);
    }
    const stream = fs.createReadStream(filePath);
    const { size } = await fs.promises.stat(filePath);
    await this.client.putObject(bucket, objectKey, stream, size, {
      'Content-Type': mimeType,
    });
    return `${this.publicBase}/${bucket}/${objectKey}`;
  }
}
