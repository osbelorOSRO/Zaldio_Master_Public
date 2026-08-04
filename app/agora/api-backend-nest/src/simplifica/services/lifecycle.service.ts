import { Injectable } from '@nestjs/common';
import {
  SimplificaArtifactType,
  isValidLifecycleTransition,
} from '../constants/artifact.constants';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import { SimplificaAdminAuditRepository } from '../repositories/admin-audit.repository';
import { SimplificaFlowCatalogRepository } from '../repositories/flow-catalog.repository';
import { SimplificaPromptCatalogRepository } from '../repositories/prompt-catalog.repository';
import { SimplificaTextCatalogRepository } from '../repositories/text-catalog.repository';

export interface ArtifactLifecycleResult {
  artifactType: SimplificaArtifactType;
  version: number;
  status: 'published' | 'rolled_back';
  rowsUpdated: number;
}

/**
 * Ciclo de vida único compartido por los 3 artefactos administrados
 * (sección 11 / TASK-055-058): draft → validated → approved → published →
 * deprecated → rolled_back. Una sola implementación reutilizada por
 * texto/flujo/prompt — no hay un ciclo distinto por tipo de artefacto.
 *
 * Las transiciones son POR VERSIÓN DE CATÁLOGO (todas las filas de esa
 * versión cambian juntas), no por fila individual: `simplifica_text_catalog`
 * tiene muchos `text_id` por versión (igual que flujo/prompt tienen muchos
 * `flow_id`/`prompt_id`), y una publicación es "esta versión completa del
 * catálogo queda disponible para nuevos bootstraps", no "este texto puntual".
 */
@Injectable()
export class SimplificaLifecycleService {
  constructor(
    private readonly textCatalog: SimplificaTextCatalogRepository,
    private readonly flowCatalog: SimplificaFlowCatalogRepository,
    private readonly promptCatalog: SimplificaPromptCatalogRepository,
    private readonly adminAudit: SimplificaAdminAuditRepository,
  ) {}

  /** approved → published (sección 11.1/16.13). Solo afecta bootstraps nuevos. */
  async publish(
    artifactType: SimplificaArtifactType,
    version: number,
    performedBy: string,
    reason?: string,
  ): Promise<ArtifactLifecycleResult> {
    return this.transition(
      artifactType,
      version,
      'approved',
      'published',
      performedBy,
      reason,
      'artifact_publish',
    );
  }

  /**
   * published → rolled_back (sección 11.2). No reescribe checkpoints
   * existentes — el efecto es exclusivamente sobre qué versión resuelven
   * los próximos bootstraps (`resolveCurrentPublishedVersion`), nunca sobre
   * hilos con checkpoint ya creado.
   */
  async rollback(
    artifactType: SimplificaArtifactType,
    version: number,
    performedBy: string,
    reason?: string,
  ): Promise<ArtifactLifecycleResult> {
    return this.transition(
      artifactType,
      version,
      'published',
      'rolled_back',
      performedBy,
      reason,
      'artifact_rollback',
    );
  }

  /**
   * Última versión totalmente `published` de un artefacto — la que debe
   * ofrecerse a un bootstrap nuevo (sección 11.1). Si no queda ninguna
   * (p. ej. tras un rollback sin republicar nada), falla explícito
   * (`503 TEMPORARY_BACKEND_FAILURE`, sección 11.2) en vez de servir una
   * versión `draft`/`deprecated` sin aprobar. Bloque reutilizable: quien
   * resuelva la versión de un bootstrap nuevo (fuera de alcance de este
   * sprint, ver notas de TASK-055-059) debe pasar por acá, no inventar su
   * propia consulta.
   */
  async resolveCurrentPublishedVersion(
    artifactType: SimplificaArtifactType,
  ): Promise<number> {
    const version =
      await this.repoFor(artifactType).findLatestPublishedVersion();
    if (version === null) {
      throw new SimplificaDomainException(
        'TEMPORARY_BACKEND_FAILURE',
        `No existe versión published para el artefacto '${artifactType}'`,
        { artifactType },
      );
    }
    return version;
  }

  private async transition(
    artifactType: SimplificaArtifactType,
    version: number,
    fromStatus: 'approved' | 'published',
    toStatus: 'published' | 'rolled_back',
    performedBy: string,
    reason: string | undefined,
    auditActionType: 'artifact_publish' | 'artifact_rollback',
  ): Promise<ArtifactLifecycleResult> {
    if (!isValidLifecycleTransition(fromStatus, toStatus)) {
      // Defensa en profundidad: con el matrix actual esto nunca dispara
      // para publish/rollback, pero documenta la regla en un solo lugar.
      throw new SimplificaDomainException(
        'VALIDATION_ERROR',
        `Transición ${fromStatus} → ${toStatus} no es válida en el ciclo de vida`,
        { artifactType, from: fromStatus, to: toStatus },
      );
    }

    const repo = this.repoFor(artifactType);
    const rows = await repo.findStatusesByVersion(version);
    if (rows.length === 0) {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        `No existe versión ${version} del catálogo de '${artifactType}'`,
        { artifactType, version },
      );
    }

    const notInExpectedStatus = rows.filter((row) => row.status !== fromStatus);
    if (notInExpectedStatus.length > 0) {
      throw new SimplificaDomainException(
        'VALIDATION_ERROR',
        `Todas las filas de la versión ${version} deben estar en estado ` +
          `'${fromStatus}' antes de transicionar a '${toStatus}'`,
        {
          artifactType,
          version,
          expectedStatus: fromStatus,
          rowsWithUnexpectedStatus: notInExpectedStatus.length,
        },
      );
    }

    const rowsUpdated = await repo.transitionVersion(
      version,
      fromStatus,
      toStatus,
    );
    if (rowsUpdated !== rows.length) {
      // Modificación concurrente entre el SELECT de arriba y el UPDATE:
      // no todas las filas seguían en `fromStatus`. Mismo espíritu que el
      // control optimista de checkpoints (revision) — no reintentable a
      // ciegas, el llamador debe re-verificar el estado.
      throw new SimplificaDomainException(
        'REVISION_CONFLICT',
        `El estado de la versión ${version} cambió durante la transición`,
        { artifactType, version, expected: rows.length, updated: rowsUpdated },
      );
    }

    await this.adminAudit.record({
      actionType: auditActionType,
      sessionId: null,
      performedBy,
      fromVersion: null,
      toVersion: version,
      reason: reason ?? null,
    });

    return { artifactType, version, status: toStatus, rowsUpdated };
  }

  private repoFor(artifactType: SimplificaArtifactType): {
    findStatusesByVersion(version: number): Promise<{ status: string }[]>;
    transitionVersion(
      version: number,
      fromStatus: string,
      toStatus: string,
    ): Promise<number>;
    findLatestPublishedVersion(): Promise<number | null>;
  } {
    switch (artifactType) {
      case 'texto':
        return this.textCatalog;
      case 'flujo':
        return this.flowCatalog;
      case 'prompt':
        return this.promptCatalog;
    }
  }
}
