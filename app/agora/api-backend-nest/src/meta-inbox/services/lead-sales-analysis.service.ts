import { Injectable, NotFoundException } from '@nestjs/common';
import { UpsertSalesAnalysisDto } from '../dto';
import { inferAgeRangeFromRut } from './lead-enrichment';
import {
  LeadSalesAnalysisRepository,
  SalesAnalysisRow,
} from '../repositories/lead-sales-analysis.repository';

export type { SalesAnalysisRow } from '../repositories/lead-sales-analysis.repository';

@Injectable()
export class LeadSalesAnalysisService {
  constructor(private readonly repo: LeadSalesAnalysisRepository) {}

  async upsert(
    sessionId: string,
    dto: UpsertSalesAnalysisDto,
  ): Promise<SalesAnalysisRow> {
    const contact = await this.repo.findContactInfoBySession(sessionId);

    const ageRange =
      !dto.ageRange || dto.ageRange === 'NO_DEFINIDO'
        ? inferAgeRangeFromRut(contact.rut)
        : dto.ageRange;

    return this.repo.upsert(sessionId, {
      leadType: dto.leadType ?? 'DESCONOCIDO',
      ageRange,
      sex: dto.sex ?? 'NO_IDENTIFICADO',
      customerType: dto.customerType ?? 'NO_DEFINIDO',
      purchaseIntent: dto.purchaseIntent ?? 'NO_DEFINIDO',
      result: dto.result ?? 'EN_PROCESO',
      planContracted: dto.planContracted ?? null,
      saleType: dto.saleType ?? null,
      lossReason: dto.lossReason ?? null,
      verbalizationTags: dto.verbalizationTags,
      verbalizationText: dto.verbalizationText ?? null,
    });
  }

  findBySession(sessionId: string): Promise<SalesAnalysisRow | null> {
    return this.repo.findBySession(sessionId);
  }

  async assertSessionExists(sessionId: string): Promise<void> {
    const exists = await this.repo.existsThreadSession(sessionId);
    if (!exists) throw new NotFoundException('thread_not_found');
  }

  upsertFromN8n(
    sessionId: string,
    input: {
      leadType?: string;
      ageRange?: string;
      sex?: string;
      customerType?: string;
      purchaseIntent?: string;
      verbalizationTags?: string[];
      verbalizationText?: string;
    },
  ): Promise<SalesAnalysisRow> {
    return this.repo.upsertFromN8n(sessionId, input);
  }

  async patchFromN8n(
    sessionId: string,
    input: {
      leadType?: string;
      ageRange?: string;
      sex?: string;
      customerType?: string;
      purchaseIntent?: string;
      verbalizationTags?: string[];
      verbalizationText?: string;
    },
  ): Promise<SalesAnalysisRow> {
    const contact = await this.repo.findContactInfoBySession(sessionId);
    const ageRange =
      !input.ageRange || input.ageRange === 'NO_DEFINIDO'
        ? inferAgeRangeFromRut(contact.rut)
        : input.ageRange;

    const updated = await this.repo.patchFromN8n(sessionId, {
      leadType: input.leadType,
      ageRange: ageRange !== 'NO_DEFINIDO' ? ageRange : null,
      sex: input.sex,
      customerType: input.customerType,
      purchaseIntent: input.purchaseIntent,
      verbalizationTags: input.verbalizationTags,
      verbalizationText: input.verbalizationText,
    });
    if (!updated) throw new NotFoundException('lead_analysis_not_found');
    return updated;
  }

  /**
   * PATCH del análisis de lead para SIMPLIFICA (diseño técnico v3, 16.12).
   *
   * A diferencia de `patchFromN8n`, permite fijar `result` (GANADO/PERDIDO) y
   * NO infiere `age_range` a partir del RUT: la clasificación de `sex` y el
   * lookup de `age_range` se resuelven en el handler CREATE_HANDOFF (lado
   * SIMPLIFICA), no aquí. Este método es un create/update/set-result plano:
   * los campos se escriben tal cual llegan (solo se tocan los enviados).
   */
  async patchForSimplifica(
    sessionId: string,
    input: {
      leadType?: string;
      ageRange?: string;
      sex?: string;
      customerType?: string;
      purchaseIntent?: string;
      verbalizationTags?: string[];
      verbalizationText?: string;
      result?: string;
    },
  ): Promise<SalesAnalysisRow> {
    const updated = await this.repo.patchFromSimplifica(sessionId, {
      leadType: input.leadType,
      ageRange:
        input.ageRange && input.ageRange !== 'NO_DEFINIDO'
          ? input.ageRange
          : null,
      sex: input.sex,
      customerType: input.customerType,
      purchaseIntent: input.purchaseIntent,
      verbalizationTags: input.verbalizationTags,
      verbalizationText: input.verbalizationText,
      result: input.result,
    });
    if (!updated) throw new NotFoundException('lead_analysis_not_found');
    return updated;
  }

  findResultBySession(sessionId: string): Promise<string | null> {
    return this.repo.findResultBySession(sessionId);
  }
}
