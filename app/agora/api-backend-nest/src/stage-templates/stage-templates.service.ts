import { Injectable, NotFoundException } from '@nestjs/common';
import {
  StageTemplatesRepository,
  StageTemplateRow,
} from './repositories/stage-templates.repository';
import { CreateStageTemplateDto } from './dto/create-stage-template.dto';
import { UpdateStageTemplateDto } from './dto/update-stage-template.dto';

export type { StageTemplateRow } from './repositories/stage-templates.repository';

@Injectable()
export class StageTemplatesService {
  constructor(private readonly repo: StageTemplatesRepository) {}

  findAll(stageActual?: string): Promise<StageTemplateRow[]> {
    return this.repo.findAll(stageActual);
  }

  async findOne(id: number): Promise<StageTemplateRow> {
    const rows = await this.repo.findById(id);
    if (!rows[0])
      throw new NotFoundException(`stage_template ${id} no encontrado`);
    return rows[0];
  }

  create(dto: CreateStageTemplateDto): Promise<StageTemplateRow> {
    return this.repo.insert(dto);
  }

  async update(
    id: number,
    dto: UpdateStageTemplateDto,
  ): Promise<StageTemplateRow> {
    await this.findOne(id);

    const updated = await this.repo.updateFields(id, dto);
    return updated ?? this.findOne(id);
  }

  async remove(id: number): Promise<{ ok: boolean; id: number }> {
    await this.findOne(id);
    await this.repo.delete(id);
    return { ok: true, id };
  }
}
