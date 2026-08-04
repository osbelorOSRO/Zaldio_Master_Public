import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
import fs from 'fs';

const MASTER_OBJECT_PREFIX = 'master';

/**
 * Fork de MinioService para master: prefijo de objeto fijo ("master"),
 * nunca TENANT_ID — master no comparte namespace de storage con tenant.
 */
@Injectable()
export class MasterMinioService implements OnModuleInit {
  private readonly logger = new Logger(MasterMinioService.name);
  private readonly client: Client;
  private readonly bucket: string;
  private readonly publicBase: string;

  constructor(private readonly config: ConfigService) {
    const endpoint = this.config.get<string>('MINIO_ENDPOINT') || '';
    const port = parseInt(this.config.get<string>('MINIO_PORT') || '9000', 10);
    const useSSL = this.config.get<string>('MINIO_USE_SSL') === 'true';

    this.bucket = this.config.get<string>('MINIO_BUCKET') || 'agora-media';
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

  async onModuleInit() {
    try {
      await this.client.bucketExists(this.bucket);
      this.logger.log(`✅ MinIO conectado (master) — bucket: ${this.bucket}`);
    } catch (err: any) {
      this.logger.error(`⚠️ MinIO no disponible (master): ${err?.message}`);
    }
  }

  async uploadFile(
    filePath: string,
    filename: string,
    mimeType: string,
  ): Promise<string> {
    const objectKey = `${MASTER_OBJECT_PREFIX}/${filename.replace(/^\/+/, '')}`;
    const exists = await this.client.bucketExists(this.bucket);
    if (!exists) {
      await this.client.makeBucket(this.bucket, '');
      this.logger.log(`Bucket ${this.bucket} creado automáticamente`);
    }
    const stream = fs.createReadStream(filePath);
    const { size } = await fs.promises.stat(filePath);
    await this.client.putObject(this.bucket, objectKey, stream, size, {
      'Content-Type': mimeType,
    });
    return `${this.publicBase}/${this.bucket}/${objectKey}`;
  }
}
