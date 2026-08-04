import { BadRequestException, Injectable } from '@nestjs/common';
import {
  OfferContextRepository,
  OfferEventRow,
  OfferPlanRow,
  OfferPlanCatalogRow,
} from '../repositories/offer-context.repository';

export type {
  OfferEventRow,
  OfferPlanRow,
  OfferPlanCatalogRow,
} from '../repositories/offer-context.repository';

export type OfferCatalogLevelRow = {
  nivel: number;
  precioNormal: number;
  nombre: string | null;
  codigo1Linea: string | null;
  codigo2Lineas: string | null;
  codigo3Lineas: string | null;
  codigo4Lineas: string | null;
  codigo5Lineas: string | null;
  codigos: string[];
};

export type OfferCandidateRow = {
  nivel: number;
  codigo: string;
  nombre: string | null;
  precioBase: string | number;
  precioNormal: number;
  lineas: number | null;
  descripcion: string | null;
  urlArchivo: string | null;
  duracionPrecio: string | null;
  gigas: number | null;
  minutos: string | null;
  tieneRedesLibres: boolean | null;
  roaming: string | null;
  // precioUnico (2026-07-31): true = precioBase es el precio permanente,
  // sin duración ni precioNormal — simplifica-service arma el texto
  // "$precioBase/mes para siempre" en vez del texto de 2 tramos.
  precioUnico: boolean;
};

@Injectable()
export class OfferContextService {
  constructor(private readonly repo: OfferContextRepository) {}

  async createOfferEventForAutomation(input: {
    sessionId: string;
    stageActual: string;
    tipo: string;
    codigo: string;
    decision?: string;
    idempotencyKey?: string;
  }): Promise<OfferEventRow> {
    const normalizedDecision = (input.decision || 'indefinido')
      .trim()
      .toLowerCase();
    const plan = await this.getOfferPlanByCode(input.codigo);

    return this.repo.insertOfferEvent({
      sessionId: input.sessionId,
      stageActual: input.stageActual,
      tipo: input.tipo,
      codigo: plan.codigo,
      nombrePlan: plan.nombre,
      precioBase: plan.precioBase,
      descripcion: plan.descripcion,
      precioNormal: plan.precioNormal,
      urlArchivo: plan.urlArchivo,
      decision: normalizedDecision,
      idempotencyKey: input.idempotencyKey?.trim() || null,
    });
  }

  async getOfferEventById(id: string): Promise<OfferEventRow> {
    const row = await this.repo.findOfferEventById(id);
    if (!row) throw new BadRequestException(`offer_event_not_found:${id}`);
    return row;
  }

  async updateOfferEventForAutomation(
    id: string,
    input: {
      sessionId?: string;
      stageActual?: string;
      tipo?: string;
      codigo?: string;
      decision?: string;
      idempotencyKey?: string;
    },
  ): Promise<OfferEventRow> {
    const current = await this.getOfferEventById(id);
    const hasChanges = Object.values(input).some(
      (value) =>
        value !== undefined && value !== null && String(value).trim() !== '',
    );

    if (!hasChanges) throw new BadRequestException('offer_event_update_empty');

    const nextCodigo = input.codigo?.trim() || current.codigo;
    const plan = input.codigo
      ? await this.getOfferPlanByCode(nextCodigo)
      : {
          codigo: current.codigo,
          nombre: current.nombrePlan,
          precioBase: current.precioBase,
          descripcion: current.descripcion,
          precioNormal: current.precioNormal,
          urlArchivo: current.urlArchivo,
        };

    const normalizedDecision = (
      input.decision ||
      current.decision ||
      'indefinido'
    )
      .trim()
      .toLowerCase();

    const updated = await this.repo.updateOfferEvent(id, {
      sessionId: input.sessionId?.trim() || current.sessionId,
      stageActual: input.stageActual?.trim() || current.stageActual,
      tipo: input.tipo?.trim() || current.tipo,
      codigo: plan.codigo,
      nombrePlan: plan.nombre,
      precioBase: plan.precioBase,
      descripcion: plan.descripcion,
      precioNormal: plan.precioNormal,
      urlArchivo: plan.urlArchivo,
      decision: normalizedDecision,
    });
    return updated!;
  }

  listOfferEvents(input: {
    sessionId?: string;
    codigo?: string;
    decision?: string;
    stageActual?: string;
    tipo?: string;
  }): Promise<OfferEventRow[]> {
    return this.repo.listOfferEvents(input);
  }

  async getOfferContextForAutomation(input: {
    sessionId: string;
    stageActual?: string;
    modo?: string;
    decision?: string;
    currentOfferId?: string;
    currentCodigo?: string;
    lineas?: number;
  }) {
    const sessionId = input.sessionId?.trim();
    if (!sessionId) throw new BadRequestException('Debes enviar sessionId');

    const modo = this.normalizeOfferMode(input.modo);
    const eventTipo = modo === 'portabilidad_postpago' ? 'portabilidad' : modo;
    const recentEvents = await this.listOfferEvents({
      sessionId,
      stageActual: input.stageActual?.trim() || undefined,
      tipo: eventTipo,
    });

    let currentOffer: OfferEventRow | null = null;
    if (input.currentOfferId?.trim()) {
      currentOffer = await this.getOfferEventById(input.currentOfferId.trim());
    } else if (input.currentCodigo?.trim()) {
      currentOffer = this.offerPlanToEventSnapshot(
        await this.getOfferPlanByCode(input.currentCodigo.trim()),
        sessionId,
        input.stageActual?.trim() || recentEvents[0]?.stageActual || '',
        eventTipo,
      );
    } else {
      const decision = input.decision?.trim().toLowerCase();
      currentOffer =
        (decision
          ? recentEvents.find((event) => event.decision === decision)
          : null) ||
        recentEvents[0] ||
        null;
    }

    const rawCatalog = await this.repo.listOfferCatalogPlans();
    const filteredCatalog = rawCatalog.filter((plan) => {
      const lineas = Number(plan.lineas ?? 0);
      if ((plan.tipo || '').toLowerCase() === 'adicional') return false;
      if (!Number.isFinite(lineas) || lineas <= 0) return false;
      // Inclusión explícita por trámite (2026-07-22, reemplaza los flags de
      // exclusión excluyeAlta/excluyePortabilidadPostpago): una fila solo
      // aplica al modo pedido si su flag correspondiente es true.
      switch (modo) {
        case 'alta':
          if (plan.aplicaAlta !== true) return false;
          break;
        case 'salto_prepago':
          if (plan.aplicaSalta !== true) return false;
          break;
        case 'portabilidad_prepago':
          if (plan.aplicaPreAPost !== true) return false;
          break;
        case 'portabilidad':
        case 'portabilidad_postpago':
        default:
          if (plan.aplicaPostAPost !== true) return false;
          break;
      }
      return this.toFiniteNumber(plan.precioNormal) !== null;
    });

    const catalog = this.buildOfferCatalogLevels(filteredCatalog);
    const codeLevel = new Map<string, number>();
    for (const level of catalog) {
      for (const codigo of level.codigos) {
        codeLevel.set(codigo, level.nivel);
      }
    }

    const currentPrecioNormal = this.toFiniteNumber(currentOffer?.precioNormal);
    const currentLevel =
      (currentOffer?.codigo ? codeLevel.get(currentOffer.codigo) : undefined) ||
      catalog.find((level) => level.precioNormal === currentPrecioNormal)
        ?.nivel ||
      null;
    const currentCodigo = currentOffer?.codigo || null;
    const candidates = this.buildOfferCandidates(
      filteredCatalog,
      codeLevel,
      currentCodigo,
    );
    const matchingRequestedLines = this.matchingRequestedLineCandidates({
      candidates,
      modo,
      requestedLineas: input.lineas,
    });

    return {
      sessionId,
      modo,
      eventTipo,
      requestedLineas: input.lineas ?? null,
      currentOffer,
      currentLevel,
      catalog,
      validCandidates: {
        cheaper: currentLevel
          ? candidates.filter((candidate) => candidate.nivel < currentLevel)
          : [],
        sameLevelDifferentLines: currentLevel
          ? candidates.filter((candidate) => candidate.nivel === currentLevel)
          : [],
        higherLevel: currentLevel
          ? candidates.filter((candidate) => candidate.nivel > currentLevel)
          : [],
        matchingRequestedLines,
        all: candidates,
      },
      recentEvents: recentEvents.slice(0, 10),
      constraints: [
        'Usar solo codigos presentes en validCandidates o catalog.',
        'No ofrecer codigos excluidos por modo.',
        'No usar el mismo codigo actual como contraoferta.',
        'No inventar precios, codigos, descuentos ni condiciones comerciales.',
        'Si el usuario pide equipo/subsidio y no hay dato disponible, derivar a soporte humano.',
      ],
    };
  }

  async getOfferPlanByCode(codigo: string): Promise<OfferPlanRow> {
    const normalizedCode = (codigo || '').trim();
    if (!normalizedCode)
      throw new BadRequestException('Debes enviar un codigo valido');

    const row = await this.repo.findOfferPlanByCode(normalizedCode);
    if (!row)
      throw new BadRequestException(`codigo_no_encontrado:${normalizedCode}`);
    return row;
  }

  private normalizeOfferMode(
    modo?: string,
  ):
    | 'alta'
    | 'portabilidad'
    | 'portabilidad_postpago'
    | 'portabilidad_prepago'
    | 'salto_prepago' {
    const normalized = (modo || 'portabilidad').trim().toLowerCase();
    if (
      normalized === 'alta' ||
      normalized === 'portabilidad' ||
      normalized === 'portabilidad_postpago' ||
      normalized === 'portabilidad_prepago' ||
      normalized === 'salto_prepago'
    ) {
      return normalized;
    }
    return 'portabilidad';
  }

  private buildOfferCatalogLevels(
    plans: OfferPlanCatalogRow[],
  ): OfferCatalogLevelRow[] {
    const groups = new Map<number, OfferPlanCatalogRow[]>();
    for (const plan of plans) {
      const precioNormal = this.toFiniteNumber(plan.precioNormal);
      if (precioNormal === null) continue;
      groups.set(precioNormal, [...(groups.get(precioNormal) || []), plan]);
    }

    return Array.from(groups.entries())
      .sort(([left], [right]) => left - right)
      .map(([precioNormal, group], index) => {
        const sorted = group.sort(
          (left, right) =>
            Number(left.lineas ?? 0) - Number(right.lineas ?? 0) ||
            left.codigo.localeCompare(right.codigo),
        );
        const codeForLines = (lineas: number) =>
          sorted.find((plan) => Number(plan.lineas ?? 0) === lineas)?.codigo ||
          null;

        return {
          nivel: index + 1,
          precioNormal,
          nombre: sorted[0]?.nombre || null,
          codigo1Linea: codeForLines(1),
          codigo2Lineas: codeForLines(2),
          codigo3Lineas: codeForLines(3),
          codigo4Lineas: codeForLines(4),
          codigo5Lineas: codeForLines(5),
          codigos: sorted.map((plan) => plan.codigo),
        };
      });
  }

  private buildOfferCandidates(
    plans: OfferPlanCatalogRow[],
    codeLevel: Map<string, number>,
    currentCodigo?: string | null,
  ): OfferCandidateRow[] {
    return plans
      .filter((plan) => plan.codigo !== currentCodigo)
      .map((plan) => ({
        nivel: codeLevel.get(plan.codigo) || 0,
        codigo: plan.codigo,
        nombre: plan.nombre || null,
        precioBase: plan.precioBase,
        precioNormal: this.toFiniteNumber(plan.precioNormal) || 0,
        lineas: plan.lineas ?? null,
        descripcion: plan.descripcion,
        urlArchivo: plan.urlArchivo,
        duracionPrecio: plan.duracionPrecio ?? null,
        gigas: plan.gigas ?? null,
        minutos: plan.minutos ?? null,
        tieneRedesLibres: plan.tieneRedesLibres ?? null,
        roaming: plan.roaming ?? null,
        precioUnico: plan.precioUnico,
      }))
      .filter((candidate) => candidate.nivel > 0)
      .sort(
        (left, right) =>
          left.nivel - right.nivel ||
          Number(left.lineas ?? 0) - Number(right.lineas ?? 0) ||
          left.codigo.localeCompare(right.codigo),
      );
  }

  private matchingRequestedLineCandidates(input: {
    candidates: OfferCandidateRow[];
    modo: string;
    requestedLineas?: number;
  }): OfferCandidateRow[] {
    if (!input.requestedLineas) return [];

    const exactMatches = input.candidates.filter(
      (candidate) => candidate.lineas === input.requestedLineas,
    );
    if (exactMatches.length > 0) return exactMatches;

    if (!this.usesBaseCandidateFallback(input.modo)) return [];

    const baseCandidate =
      input.candidates.find((candidate) => candidate.lineas === 1) ||
      input.candidates[0];
    return baseCandidate ? [baseCandidate] : [];
  }

  private usesBaseCandidateFallback(modo: string): boolean {
    return modo === 'portabilidad' || modo === 'portabilidad_postpago';
  }

  private offerPlanToEventSnapshot(
    plan: OfferPlanRow,
    sessionId: string,
    stageActual: string,
    tipo: string,
  ): OfferEventRow {
    return {
      id: '',
      sessionId,
      stageActual,
      tipo,
      codigo: plan.codigo,
      nombrePlan: plan.nombre,
      precioBase: String(plan.precioBase),
      descripcion: plan.descripcion,
      precioNormal:
        plan.precioNormal === null || plan.precioNormal === undefined
          ? null
          : String(plan.precioNormal),
      urlArchivo: plan.urlArchivo,
      duracionPrecio: plan.duracionPrecio ?? null,
      gigas: plan.gigas ?? null,
      minutos: plan.minutos ?? null,
      tieneRedesLibres: plan.tieneRedesLibres ?? null,
      roaming: plan.roaming ?? null,
      precioUnico: plan.precioUnico,
      decision: 'indefinido',
      createdAt: new Date(),
      updatedAt: null,
    };
  }

  private toFiniteNumber(
    value: string | number | null | undefined,
  ): number | null {
    if (value === null || value === undefined || value === '') return null;
    const numberValue = Number(value);
    return Number.isFinite(numberValue) ? numberValue : null;
  }
}
