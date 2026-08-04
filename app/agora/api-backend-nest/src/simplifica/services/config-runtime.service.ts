import { Injectable } from '@nestjs/common';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import {
  CheckpointRow,
  SimplificaCheckpointRepository,
} from '../repositories/checkpoint.repository';
import { SimplificaFlowCatalogRepository } from '../repositories/flow-catalog.repository';
import { SimplificaPromptCatalogRepository } from '../repositories/prompt-catalog.repository';
import { SimplificaTextCatalogRepository } from '../repositories/text-catalog.repository';
import { SimplificaLifecycleService } from './lifecycle.service';
import { SimplificaArtifactType } from '../constants/artifact.constants';

export interface ConfigRuntimeTextEntry {
  textId: string;
  content: string;
  channel: string | null;
}

export interface ConfigRuntimeFlowEntry {
  flowId: string;
  definition: unknown;
}

export interface ConfigRuntimePromptEntry {
  promptId: string;
  content: string;
}

/**
 * Respuesta de GET /simplifica/v1/config/runtime (sección 16.7). TASK-096
 * hizo reales `textCatalogVersion` + `textCatalog`. TASK-055 (este sprint)
 * hace reales `flowVersion`/`flowDefinitions` y agrega
 * `promptVersion`/`promptCatalog` (no listados en el contrato original de
 * 16.7, que solo mostraba un ejemplo de textos — se agregan siguiendo el
 * mismo criterio: un hilo también fija `promptVersion` en su checkpoint,
 * sección 11). `offerCatalogSnapshot` / `eligibilityTree*` siguen `null` a
 * propósito: fuera de alcance de este sprint (offerCatalogSnapshot no tiene
 * ciclo de publicación administrado, sección 16.9; eligibilityTree* no es
 * uno de los 3 artefactos administrados por TASK-055).
 */
export interface ConfigRuntimeResponse {
  textCatalogVersion: number;
  textCatalog: ConfigRuntimeTextEntry[];
  offerCatalogSnapshot: string | null;
  eligibilityTreeVersion: number | null;
  eligibilityTrees: string | null;
  flowVersion: number;
  flowDefinitions: ConfigRuntimeFlowEntry[];
  promptVersion: number;
  promptCatalog: ConfigRuntimePromptEntry[];
}

export interface ConfigRuntimeInput {
  flowId?: string;
  sessionId?: string;
  textCatalogVersion?: number;
  flowVersion?: number;
  promptVersion?: number;
  channel?: string;
}

/**
 * Configuración versionada de runtime (sección 16.7). Cada uno de los 3
 * campos de versión (texto/flujo/prompt) se resuelve con la misma
 * prioridad: explícito > versión fijada por el checkpoint del hilo
 * (sección 11.1) > última versión `published` del artefacto
 * (`SimplificaLifecycleService.resolveCurrentPublishedVersion` — misma
 * fuente que usa `SimplificaBootstrapService` para un hilo nuevo, así "la
 * versión que ve un bootstrap fresco" y "la versión que devuelve
 * config/runtime por defecto" son siempre el mismo número). El checkpoint
 * se busca como máximo una vez por request, aunque más de un campo lo
 * necesite. Corrección 2026-07-22: antes leía variables de entorno fijas
 * (SIMPLIFICA_TEXT_CATALOG_VERSION/FLOW/PROMPT), lo que hacía que
 * publish/rollback (Sprint 9) no tuviera ningún efecto sobre qué versión
 * ve un bootstrap nuevo — ver hallazgo documentado en TASK-076/ops/RUNBOOKS.md
 * sección 11. Si no hay ninguna versión `published` para un artefacto,
 * resolveCurrentPublishedVersion lanza 503 TEMPORARY_BACKEND_FAILURE
 * (sección 11.2) — comportamiento intencional, no un caso a amortiguar acá.
 */
@Injectable()
export class SimplificaConfigRuntimeService {
  constructor(
    private readonly textCatalog: SimplificaTextCatalogRepository,
    private readonly flowCatalog: SimplificaFlowCatalogRepository,
    private readonly promptCatalog: SimplificaPromptCatalogRepository,
    private readonly checkpoints: SimplificaCheckpointRepository,
    private readonly lifecycle: SimplificaLifecycleService,
  ) {}

  async getRuntimeConfig(
    input: ConfigRuntimeInput,
  ): Promise<ConfigRuntimeResponse> {
    let checkpointPromise: Promise<CheckpointRow> | null = null;
    const loadCheckpoint = (): Promise<CheckpointRow> => {
      if (!checkpointPromise) {
        checkpointPromise = this.loadCheckpointOrThrow(
          input.sessionId as string,
        );
      }
      return checkpointPromise;
    };

    const textCatalogVersion = await this.resolveVersion(
      input.textCatalogVersion,
      input.sessionId,
      (cp) => cp.textCatalogVersion,
      'texto',
      loadCheckpoint,
    );
    const flowVersion = await this.resolveVersion(
      input.flowVersion,
      input.sessionId,
      (cp) => cp.flowVersion,
      'flujo',
      loadCheckpoint,
    );
    const promptVersion = await this.resolveVersion(
      input.promptVersion,
      input.sessionId,
      (cp) => cp.promptVersion,
      'prompt',
      loadCheckpoint,
    );

    const [textRows, flowRows, promptRows] = await Promise.all([
      this.textCatalog.findByVersion(textCatalogVersion, input.channel ?? null),
      this.flowCatalog.findByVersion(flowVersion),
      this.promptCatalog.findByVersion(promptVersion),
    ]);

    const filteredFlowRows = input.flowId
      ? flowRows.filter((row) => row.flowId === input.flowId)
      : flowRows;

    return {
      textCatalogVersion,
      textCatalog: textRows.map((row) => ({
        textId: row.textId,
        content: row.content,
        channel: row.channel,
      })),
      flowVersion,
      flowDefinitions: filteredFlowRows.map((row) => ({
        flowId: row.flowId,
        definition: row.definition,
      })),
      promptVersion,
      promptCatalog: promptRows.map((row) => ({
        promptId: row.promptId,
        content: row.content,
      })),
      // Pendientes de su propia tarea (contrato 16.7 completo, ver docstring
      // de ConfigRuntimeResponse).
      offerCatalogSnapshot: null,
      eligibilityTreeVersion: null,
      eligibilityTrees: null,
    };
  }

  private async resolveVersion(
    explicit: number | undefined,
    sessionId: string | undefined,
    fromCheckpoint: (checkpoint: CheckpointRow) => number,
    artifactType: SimplificaArtifactType,
    loadCheckpoint: () => Promise<CheckpointRow>,
  ): Promise<number> {
    if (explicit !== undefined) {
      return explicit;
    }
    if (sessionId) {
      const checkpoint = await loadCheckpoint();
      return fromCheckpoint(checkpoint);
    }
    return this.lifecycle.resolveCurrentPublishedVersion(artifactType);
  }

  private async loadCheckpointOrThrow(
    sessionId: string,
  ): Promise<CheckpointRow> {
    const checkpoint = await this.checkpoints.findBySessionId(sessionId);
    if (!checkpoint) {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        'No existe checkpoint para el sessionId dado',
        { sessionId },
      );
    }
    return checkpoint;
  }
}
