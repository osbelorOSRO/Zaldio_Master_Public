import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreatePosteoDto } from '../dto/create-posteo.dto';
import { N8nResultadoDto } from '../dto/n8n-resultado.dto';

@Injectable()
export class SocialPostingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findCalendario(desde: Date, hasta: Date): Promise<Record<string, unknown>[]> {
    return this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT id, fecha, caption, url_imagen, imagen_id, estado,
              red_social, id_red_social, id_post, created_at, updated_at
       FROM posteos_programados
       WHERE fecha >= $1 AND fecha < $2
         AND deleted_at IS NULL
       ORDER BY fecha ASC, id ASC`,
      desde,
      hasta,
    );
  }

  async insert(
    dto: CreatePosteoDto,
    now: string,
  ): Promise<Record<string, unknown>> {
    const rows = await this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `INSERT INTO posteos_programados
         (fecha, caption, url_imagen, imagen_id, estado, red_social, id_red_social, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
       RETURNING id, fecha, caption, url_imagen, imagen_id, estado, red_social, id_red_social, created_at`,
      dto.fecha,
      dto.caption ?? null,
      dto.url_imagen ?? null,
      dto.imagen_id ?? null,
      dto.estado ?? 'pendiente',
      dto.red_social ?? 'FANPAGE',
      dto.id_red_social ?? null,
      now,
    );
    return rows[0];
  }

  async updateFields(
    id: number,
    fields: string[],
    values: unknown[],
  ): Promise<Record<string, unknown> | undefined> {
    const rows = await this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `UPDATE posteos_programados SET ${fields.join(', ')}
       WHERE id = $${values.length} AND deleted_at IS NULL
       RETURNING id, fecha, caption, url_imagen, imagen_id, estado, red_social, id_red_social, id_post, created_at, updated_at`,
      ...values,
    );
    return rows[0];
  }

  async softDelete(id: number): Promise<void> {
    await this.prisma.$queryRawUnsafe(
      `UPDATE posteos_programados SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL`,
      id,
    );
  }

  findFanpageId(): Promise<Record<string, unknown>[]> {
    return this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT fanpage_id FROM meta_app_config WHERE id = 1 LIMIT 1`,
    );
  }

  findPendientesHoy(): Promise<Record<string, unknown>[]> {
    return this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT id, fecha, caption, url_imagen, imagen_id, estado, red_social, id_red_social
       FROM posteos_programados
       WHERE fecha = (CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date
         AND estado = 'pendiente'
         AND deleted_at IS NULL
       ORDER BY id ASC`,
    );
  }

  async registrarResultado(
    id: number,
    dto: N8nResultadoDto,
  ): Promise<Record<string, unknown>[]> {
    return this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `UPDATE posteos_programados
       SET estado = $1,
           id_post = $2,
           raw = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, estado, id_post, updated_at`,
      dto.estado,
      dto.id_post ?? null,
      dto.raw ? JSON.stringify(dto.raw) : null,
      id,
    );
  }

  findById(id: number): Promise<Record<string, unknown>[]> {
    return this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT id, fecha, caption, url_imagen, imagen_id, estado, red_social, id_red_social, id_post, created_at, updated_at
       FROM posteos_programados WHERE id = $1 AND deleted_at IS NULL`,
      id,
    );
  }

  findIdIfExists(id: number): Promise<{ id: number }[]> {
    return this.prisma.$queryRawUnsafe<{ id: number }[]>(
      `SELECT id FROM posteos_programados WHERE id = $1 AND deleted_at IS NULL`,
      id,
    );
  }
}
