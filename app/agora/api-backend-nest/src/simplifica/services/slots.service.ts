import { Injectable } from '@nestjs/common';
import { MetaInboxService } from '../../meta-inbox/meta-inbox.service';
import {
  EVALUATION_DEPENDENT_SLOT_TYPES,
  SLOT_TO_CHECK_TYPE,
  SlotType,
} from '../constants/slot.constants';
import { SimplificaSlotsRepository } from '../repositories/slots.repository';
import { computeSlotValueFingerprint } from './evaluation-fingerprint.util';
import {
  normalizeAndValidateCantidadLineas,
  normalizeAndValidateLineas,
  normalizeAndValidateOfertaSeleccionada,
  normalizeAndValidateRut,
  normalizeAndValidateTramite,
} from './slot-normalization.util';

export interface PersistSlotResult {
  accepted: true;
  invalidatedEvaluations: string[];
}

const ACTIVE_CHECK_STATUSES = new Set(['queued', 'processing']);

/**
 * Normaliza y valida el valor crudo de un slot, según su tipo.
 * Función pura, sin dependencias — se prueba unitariamente aparte del
 * servicio (que necesita repositorios).
 */
export function normalizeSlotValue(slotType: SlotType, raw: string): unknown {
  switch (slotType) {
    case 'rut':
      return normalizeAndValidateRut(raw).formatted;
    case 'lineas':
      return normalizeAndValidateLineas(raw).formatted;
    case 'cantidad_lineas':
      return normalizeAndValidateCantidadLineas(raw);
    case 'tramite':
      return normalizeAndValidateTramite(raw);
    case 'oferta_seleccionada':
      return normalizeAndValidateOfertaSeleccionada(raw);
    case 'telefono':
      return raw;
  }
}

@Injectable()
export class SimplificaSlotsService {
  constructor(
    private readonly repo: SimplificaSlotsRepository,
    private readonly metaInbox: MetaInboxService,
  ) {}

  /**
   * Persiste o corrige un slot (sección 16.3 / TASK-007). Al corregir un
   * dato del que depende una evaluación (sección 9.3.1): normaliza, valida,
   * calcula nuevo fingerprint y, si cambió de verdad, identifica las
   * evaluaciones activas que quedaron obsoletas (nunca las muta acá — el
   * motor las procesa como CORRECTION en el siguiente commit).
   */
  async persistOrCorrect(input: {
    sessionId: string;
    slotType: SlotType;
    value: string;
  }): Promise<PersistSlotResult> {
    const normalizedValue = normalizeSlotValue(input.slotType, input.value);
    const fingerprint = computeSlotValueFingerprint(normalizedValue);

    const previous = await this.repo.findBySessionAndType(
      input.sessionId,
      input.slotType,
    );
    const changed = previous !== null && previous.fingerprint !== fingerprint;

    let invalidatedEvaluations: string[] = [];
    if (changed && EVALUATION_DEPENDENT_SLOT_TYPES.has(input.slotType)) {
      invalidatedEvaluations = await this.findActiveEvaluationIds(
        input.sessionId,
        input.slotType,
      );
    }

    await this.repo.upsert({
      sessionId: input.sessionId,
      slotType: input.slotType,
      rawValue: input.value,
      normalizedValue,
      fingerprint,
      wasCorrection: changed,
    });

    return { accepted: true, invalidatedEvaluations };
  }

  private async findActiveEvaluationIds(
    sessionId: string,
    slotType: SlotType,
  ): Promise<string[]> {
    const checkType = SLOT_TO_CHECK_TYPE[slotType];
    if (!checkType) return [];
    const checks: Array<{
      commercialCheckId: string;
      checkType: string;
      status: string | null;
    }> = await this.metaInbox.getLatestCommercialChecksForSession(sessionId);
    return checks
      .filter(
        (c) =>
          c.checkType === checkType &&
          c.status !== null &&
          ACTIVE_CHECK_STATUSES.has(c.status),
      )
      .map((c) => c.commercialCheckId);
  }
}
