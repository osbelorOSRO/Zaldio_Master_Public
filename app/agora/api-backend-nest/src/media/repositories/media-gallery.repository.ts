import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class MediaGalleryRepository {
  constructor(private readonly prisma: PrismaService) {}

  listActive(): Promise<Record<string, unknown>[]> {
    return this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT id, nombre, url, mime_type, size_bytes, created_at
       FROM galeria_imagenes_ofertas
       WHERE deleted_at IS NULL
       ORDER BY created_at DESC`,
    );
  }

  async insert(input: {
    nombre: string;
    url: string;
    bucket: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<Record<string, unknown>> {
    const rows = await this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `INSERT INTO galeria_imagenes_ofertas (nombre, url, bucket, mime_type, size_bytes, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING id, nombre, url, mime_type, size_bytes, created_at`,
      input.nombre,
      input.url,
      input.bucket,
      input.mimeType,
      input.sizeBytes,
    );
    return rows[0];
  }

  findActiveById(id: number): Promise<{ id: number }[]> {
    return this.prisma.$queryRawUnsafe<{ id: number }[]>(
      `SELECT id FROM galeria_imagenes_ofertas WHERE id = $1 AND deleted_at IS NULL`,
      id,
    );
  }

  async softDelete(id: number): Promise<void> {
    await this.prisma.$queryRawUnsafe(
      `UPDATE galeria_imagenes_ofertas SET deleted_at = NOW() WHERE id = $1`,
      id,
    );
  }
}
