import { Injectable, NotFoundException } from '@nestjs/common';
import { MetaConfigService } from '../meta-config/meta-config.service';
import { CreatePosteoDto } from './dto/create-posteo.dto';
import { UpdatePosteoDto } from './dto/update-posteo.dto';
import { N8nResultadoDto } from './dto/n8n-resultado.dto';
import { SocialPostingsRepository } from './repositories/social-postings.repository';

@Injectable()
export class SocialPostingsService {
  constructor(
    private readonly repo: SocialPostingsRepository,
    private readonly metaConfig: MetaConfigService,
  ) {}

  // ── Panel ─────────────────────────────────────────────────────────────────

  async getCalendario(mes: string) {
    // mes = "YYYY-MM"
    const [year, month] = mes.split('-').map(Number);
    const desde = new Date(year, month - 1, 1);
    const hasta = new Date(year, month, 1);

    return this.repo.findCalendario(desde, hasta);
  }

  async create(dto: CreatePosteoDto) {
    const now = new Date().toISOString();
    return this.repo.insert(dto, now);
  }

  async update(id: number, dto: UpdatePosteoDto) {
    await this.assertExists(id);
    const now = new Date().toISOString();
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (dto.caption !== undefined) {
      fields.push(`caption = $${idx++}`);
      values.push(dto.caption);
    }
    if (dto.url_imagen !== undefined) {
      fields.push(`url_imagen = $${idx++}`);
      values.push(dto.url_imagen);
    }
    if (dto.imagen_id !== undefined) {
      fields.push(`imagen_id = $${idx++}`);
      values.push(dto.imagen_id);
    }
    if (dto.estado !== undefined) {
      fields.push(`estado = $${idx++}`);
      values.push(dto.estado);
    }

    if (!fields.length) return this.findOne(id);

    fields.push(`updated_at = $${idx++}`);
    values.push(now);
    values.push(id);

    const updated = await this.repo.updateFields(id, fields, values);
    return updated;
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.repo.softDelete(id);
    return { id, deleted: true };
  }

  // ── N8N ──────────────────────────────────────────────────────────────────

  async getPendientesHoy() {
    // token desencriptado via MetaConfigService
    const token = await this.metaConfig.getSecret('meta_page_access_token');

    // fanpage_id no está encriptado — leer directo
    const configRow = await this.repo.findFanpageId();
    const fanpage_id = (configRow[0]?.fanpage_id as string) ?? null;

    const tareas = await this.repo.findPendientesHoy();

    return { token, fanpage_id, tareas };
  }

  async registrarResultado(id: number, dto: N8nResultadoDto) {
    const rows = await this.repo.registrarResultado(id, dto);
    if (!rows[0]) throw new NotFoundException(`Posteo ${id} no encontrado`);
    return rows[0];
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private async findOne(id: number) {
    const rows = await this.repo.findById(id);
    if (!rows[0]) throw new NotFoundException(`Posteo ${id} no encontrado`);
    return rows[0];
  }

  private async assertExists(id: number) {
    const rows = await this.repo.findIdIfExists(id);
    if (!rows[0]) throw new NotFoundException(`Posteo ${id} no encontrado`);
  }
}
