import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateStageTemplateDto } from '../dto/create-stage-template.dto';
import { UpdateStageTemplateDto } from '../dto/update-stage-template.dto';

export type StageTemplateRow = {
  id: string;
  stage_actual: string;
  posicion: number | null;
  posibles_match: string;
  es_fallback: boolean;
  procesa_datos: boolean;
  dato_esperado: string | null;
  nuevo_stage: string;
  tipo_respuesta: string;
  activo: boolean;
  stage_route: string | null;
  modo_default: string | null;
  factible: boolean | null;
  decision: string | null;
  accion: string | null;
  thread_flow: string | null;
  flow_order: number | null;
  created_at: Date;
  updated_at: Date;
};

const RETURNING = `id::text, stage_actual, posicion, posibles_match, es_fallback, procesa_datos,
                 dato_esperado, nuevo_stage, tipo_respuesta, activo, stage_route,
                 modo_default, factible, decision, accion, thread_flow, flow_order,
                 created_at, updated_at`;

@Injectable()
export class StageTemplatesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(stageActual?: string): Promise<StageTemplateRow[]> {
    if (stageActual) {
      return this.prisma.$queryRawUnsafe<StageTemplateRow[]>(
        `SELECT ${RETURNING}
         FROM stage_templates
         WHERE stage_actual = $1
         ORDER BY id::bigint ASC`,
        stageActual,
      );
    }

    return this.prisma.$queryRawUnsafe<StageTemplateRow[]>(
      `SELECT ${RETURNING}
       FROM stage_templates
       ORDER BY id::bigint ASC`,
    );
  }

  findById(id: number): Promise<StageTemplateRow[]> {
    return this.prisma.$queryRawUnsafe<StageTemplateRow[]>(
      `SELECT ${RETURNING}
       FROM stage_templates WHERE id = $1 LIMIT 1`,
      id,
    );
  }

  async insert(dto: CreateStageTemplateDto): Promise<StageTemplateRow> {
    const rows = await this.prisma.$queryRawUnsafe<StageTemplateRow[]>(
      `INSERT INTO stage_templates
         (stage_actual, posicion, posibles_match, es_fallback, procesa_datos,
          dato_esperado, nuevo_stage, tipo_respuesta, activo, stage_route,
          modo_default, factible, decision, accion, thread_flow, flow_order,
          created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,now(),now())
       RETURNING ${RETURNING}`,
      dto.stage_actual,
      dto.posicion ?? null,
      dto.posibles_match,
      dto.es_fallback ?? false,
      dto.procesa_datos ?? false,
      dto.dato_esperado ?? null,
      dto.nuevo_stage,
      dto.tipo_respuesta,
      dto.activo ?? true,
      dto.stage_route ?? null,
      dto.modo_default ?? null,
      dto.factible ?? null,
      dto.decision ?? null,
      dto.accion ?? null,
      dto.thread_flow ?? null,
      dto.flow_order ?? null,
    );
    return rows[0];
  }

  async updateFields(
    id: number,
    dto: UpdateStageTemplateDto,
  ): Promise<StageTemplateRow | undefined> {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    const fields: Array<keyof UpdateStageTemplateDto> = [
      'stage_actual',
      'posicion',
      'posibles_match',
      'es_fallback',
      'procesa_datos',
      'dato_esperado',
      'nuevo_stage',
      'tipo_respuesta',
      'activo',
      'stage_route',
      'modo_default',
      'factible',
      'decision',
      'accion',
      'thread_flow',
      'flow_order',
    ];

    for (const field of fields) {
      if (field in dto) {
        sets.push(`${field} = $${idx}`);
        params.push((dto as any)[field] ?? null);
        idx++;
      }
    }

    if (sets.length === 0) return undefined;

    sets.push(`updated_at = now()`);
    params.push(id);

    const rows = await this.prisma.$queryRawUnsafe<StageTemplateRow[]>(
      `UPDATE stage_templates SET ${sets.join(', ')}
       WHERE id = $${idx}
       RETURNING ${RETURNING}`,
      ...params,
    );
    return rows[0];
  }

  async delete(id: number): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM stage_templates WHERE id = $1`,
      id,
    );
  }
}
