import { Injectable } from '@nestjs/common';
import { LeadsFilterDto, PipelineFilterDto } from '../dto';
import {
  LeadsPipelineRepository,
  LeadRow,
} from '../repositories/leads-pipeline.repository';

export type { LeadRow } from '../repositories/leads-pipeline.repository';

export interface PipelineStage {
  stage: string;
  count: number;
  leads: LeadRow[];
}

export interface PipelineResult {
  /** Ordered list of stage names for this flow (derived from stage_templates.thread_flow + posicion) */
  stage_order: string[];
  stages: PipelineStage[];
  total: number;
}

@Injectable()
export class LeadsPipelineService {
  constructor(private readonly repo: LeadsPipelineRepository) {}

  getLeads(
    filters: LeadsFilterDto,
  ): Promise<{ items: LeadRow[]; total: number }> {
    return this.repo.findLeads(filters);
  }

  async getPipeline(filters: PipelineFilterDto): Promise<PipelineResult> {
    const [rows, stage_order] = await Promise.all([
      this.repo.findPipelineRows(filters),
      this.repo.getFlowStageOrder(filters.flow ?? null),
    ]);

    // Group by stage
    const stageMap = new Map<string, LeadRow[]>();
    for (const row of rows) {
      const key = row.thread_stage ?? 'inicio';
      if (!stageMap.has(key)) stageMap.set(key, []);
      stageMap.get(key)!.push(row);
    }

    // Sort stages by position defined in stage_templates (unknown stages at end)
    const orderIndex = new Map(stage_order.map((s, i) => [s, i]));
    const stages: PipelineStage[] = Array.from(stageMap.entries())
      .sort(([a], [b]) => {
        const ia = orderIndex.get(a) ?? 9999;
        const ib = orderIndex.get(b) ?? 9999;
        return ia !== ib ? ia - ib : a.localeCompare(b);
      })
      .map(([stage, leads]) => ({ stage, count: leads.length, leads }));

    return { stage_order, stages, total: rows.length };
  }
}
