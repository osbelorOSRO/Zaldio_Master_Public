import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SIMPLIFICA_INITIAL_NODE_ID,
  SIMPLIFICA_UNCLASSIFIED_FLOW_ID,
} from '../constants/checkpoint.constants';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import {
  CheckpointRow,
  SimplificaCheckpointRepository,
} from '../repositories/checkpoint.repository';
import { SimplificaBootstrapRepository } from '../repositories/bootstrap.repository';
import { SimplificaSlotsRepository } from '../repositories/slots.repository';
import { SimplificaLifecycleService } from './lifecycle.service';

export interface BootstrapResponse {
  checkpoint: {
    sessionId: string;
    actorId: string;
    flowId: string;
    flowVersion: number;
    nodeId: string;
    revision: number;
    pendingFocusId: string | null;
    activeEvaluationId: string | null;
    status: string;
    updatedAt: string;
  };
  facts: {
    rut: string | null;
    telefono: string | null;
    titularidad: boolean | null;
    /**
     * 2026-08-01, Frente 3 ("salida de N8N, datos de contacto y análisis de
     * lead"): nombre real de contacto, null si aún no hay uno (incluye el
     * placeholder 'Nuevo', nunca expuesto como si fuera un nombre real —
     * ver `SimplificaBootstrapRepository.findContactDisplayName`).
     * SIMPLIFICA lo usa para clasificar `sex` vía LLM en el handler
     * CREATE_HANDOFF (sección 16.12).
     */
    displayName: string | null;
  };
  activeEvaluation: {
    commercialCheckId: string;
    checkType: string;
    status: string | null;
  } | null;
  currentOffer: {
    id: string;
    tipo: string;
    codigo: string;
    nombrePlan: string;
    decision: string;
  } | null;
  handoff: { active: boolean };
  catalogVersions: {
    textCatalogVersion: number;
    offerCatalogSnapshot: string;
    promptVersion: number;
    schemaVersion: number;
  };
}

function toCheckpointDto(row: CheckpointRow) {
  return {
    sessionId: row.sessionId,
    actorId: row.actorId,
    flowId: row.flowId,
    flowVersion: row.flowVersion,
    nodeId: row.nodeId,
    revision: Number(row.revision),
    pendingFocusId: row.pendingFocusId,
    activeEvaluationId: row.activeEvaluationId,
    status: row.status,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Bootstrap del hilo (sección 16.1 / TASK-004). Idempotente por diseño:
 * localiza el hilo, crea el checkpoint solo si no existe (revision 0), fija
 * las versiones de configuración del hilo (sección 11: "un hilo no cambia
 * de versión por una publicación o rollback") y devuelve el estado
 * necesario para que SIMPLIFICA retome la conversación.
 *
 * Corrección 2026-07-22: flowVersion/textCatalogVersion/promptVersion
 * (los 3 artefactos administrados, sección 11) se resuelven vía
 * `SimplificaLifecycleService.resolveCurrentPublishedVersion` — antes
 * leían variables de entorno fijas, por lo que publish/rollback (Sprint 9)
 * no tenía ningún efecto sobre qué versión ve un hilo nuevo. `schemaVersion`
 * sigue leyendo su variable de entorno: no es uno de los 3 artefactos
 * administrados por API (se fija por deploy del binario, ver
 * artifact.constants.ts). Si no hay ninguna versión `published` para
 * flujo/texto/prompt, el bootstrap falla con 503 TEMPORARY_BACKEND_FAILURE
 * (sección 11.2) en vez de crear un checkpoint con una versión sin aprobar.
 */
@Injectable()
export class SimplificaBootstrapService {
  constructor(
    private readonly checkpoints: SimplificaCheckpointRepository,
    private readonly slots: SimplificaSlotsRepository,
    private readonly repo: SimplificaBootstrapRepository,
    private readonly config: ConfigService,
    private readonly lifecycle: SimplificaLifecycleService,
  ) {}

  async bootstrap(input: {
    sessionId: string;
    actorId: string;
  }): Promise<BootstrapResponse> {
    const thread = await this.repo.findThreadBySessionId(input.sessionId);
    if (!thread) {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        'Hilo no encontrado para el sessionId dado',
        { sessionId: input.sessionId },
      );
    }
    if (thread.actorExternalId !== input.actorId) {
      throw new SimplificaDomainException(
        'VALIDATION_ERROR',
        'actorId no coincide con el actor del hilo',
        { sessionId: input.sessionId },
      );
    }

    const offerCatalogSnapshot = await this.repo.computeOfferCatalogSnapshot();
    const versions = await this.resolveVersions();

    // Upsert atómico por session_id (sección 5.1.1): si ya existe, devuelve
    // el checkpoint tal cual — nunca recalcula versiones/snapshot de un hilo
    // ya iniciado (sección 11: fijado por hilo).
    const checkpoint = await this.checkpoints.createInitial({
      sessionId: input.sessionId,
      actorId: input.actorId,
      flowId: SIMPLIFICA_UNCLASSIFIED_FLOW_ID,
      flowVersion: versions.flowVersion,
      nodeId: SIMPLIFICA_INITIAL_NODE_ID,
      textCatalogVersion: versions.textCatalogVersion,
      offerCatalogSnapshot,
      promptVersion: versions.promptVersion,
      schemaVersion: versions.schemaVersion,
    });

    const [rutSlot, lineasSlot, displayName] = await Promise.all([
      this.slots.findBySessionAndType(input.sessionId, 'rut'),
      this.slots.findBySessionAndType(input.sessionId, 'cantidad_lineas'),
      this.repo.findContactDisplayName(
        thread.actorExternalId,
        thread.objectType,
      ),
    ]);
    const lineasValue = lineasSlot?.normalizedValue;
    const facts = {
      rut: (rutSlot?.normalizedValue as string | undefined) ?? null,
      lineCount: (typeof lineasValue === 'number' ? lineasValue : null) ?? null,
      telefono: Array.isArray(lineasValue)
        ? ((lineasValue[0] as string | undefined) ?? null)
        : null,
      // No hay slot/columna backend para titularidad en este sprint.
      titularidad: null,
      displayName,
    };

    // Vigencia por hilo (sección 5.4): la evaluación activa se busca por
    // session_id (dentro del checkpoint de ESTE hilo), nunca por actor —
    // un hilo nuevo del mismo actor jamás hereda la evaluación de otro.
    let activeEvaluation: BootstrapResponse['activeEvaluation'] = null;
    if (checkpoint.activeEvaluationId) {
      const check = await this.repo.findCommercialCheckById(
        checkpoint.activeEvaluationId,
        input.sessionId,
      );
      if (check) {
        activeEvaluation = {
          commercialCheckId: check.commercialCheckId,
          checkType: check.checkType,
          status: check.status,
        };
      }
    }

    const offerEvent = await this.repo.findLatestOfferEvent(input.sessionId);

    return {
      checkpoint: toCheckpointDto(checkpoint),
      facts,
      activeEvaluation,
      currentOffer: offerEvent
        ? {
            id: offerEvent.id,
            tipo: offerEvent.tipo,
            codigo: offerEvent.codigo,
            nombrePlan: offerEvent.nombrePlan,
            decision: offerEvent.decision,
          }
        : null,
      // CREATE_HANDOFF proyecta attention_mode=HUMAN en la misma transacción
      // del commit (sección 16.10) — reflejar ese campo es suficiente para
      // que SIMPLIFICA sepa que el hilo ya fue derivado a humano.
      handoff: { active: thread.attentionMode === 'HUMAN' },
      catalogVersions: {
        textCatalogVersion: checkpoint.textCatalogVersion,
        offerCatalogSnapshot: checkpoint.offerCatalogSnapshot,
        promptVersion: checkpoint.promptVersion,
        schemaVersion: checkpoint.schemaVersion,
      },
    };
  }

  private async resolveVersions() {
    const [flowVersion, textCatalogVersion, promptVersion] = await Promise.all([
      this.lifecycle.resolveCurrentPublishedVersion('flujo'),
      this.lifecycle.resolveCurrentPublishedVersion('texto'),
      this.lifecycle.resolveCurrentPublishedVersion('prompt'),
    ]);
    return {
      flowVersion,
      textCatalogVersion,
      promptVersion,
      schemaVersion: this.readSchemaVersion(),
    };
  }

  // schemaVersion no es uno de los 3 artefactos administrados por API
  // (artifact.constants.ts) — se fija por deploy del binario, sigue
  // leyendo su propia variable de entorno.
  private readSchemaVersion(): number {
    const value = Number(this.config.get<string>('SIMPLIFICA_SCHEMA_VERSION'));
    return Number.isFinite(value) && value > 0 ? value : 1;
  }
}
