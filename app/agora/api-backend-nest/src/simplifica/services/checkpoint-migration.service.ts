import { Injectable } from '@nestjs/common';
import { isTerminalCheckpointStatus } from '../constants/checkpoint.constants';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import { SimplificaAdminAuditRepository } from '../repositories/admin-audit.repository';
import { SimplificaCheckpointRepository } from '../repositories/checkpoint.repository';
import { SimplificaFlowCatalogRepository } from '../repositories/flow-catalog.repository';

export interface CheckpointMigrationResult {
  revision: number;
  flowVersion: number;
}

/**
 * Migración manual de un hilo puntual (sección 11.4/16.13, TASK-059). Por
 * defecto un hilo nunca migra de versión solo — esta es la única vía,
 * manual y auditada, que reasigna `flowVersion` de UN checkpoint.
 * Deliberadamente separada de `SimplificaLifecycleService`: las reglas que
 * enforce (checkpoint no terminal, nodeId existe en la versión destino) no
 * tienen nada que ver con el ciclo draft→...→rolled_back de los catálogos
 * — comparten únicamente la auditoría (`simplifica_admin_audit`).
 */
@Injectable()
export class SimplificaCheckpointMigrationService {
  constructor(
    private readonly checkpoints: SimplificaCheckpointRepository,
    private readonly flowCatalog: SimplificaFlowCatalogRepository,
    private readonly adminAudit: SimplificaAdminAuditRepository,
  ) {}

  async migrate(input: {
    sessionId: string;
    targetFlowVersion: number;
    reason: string;
    performedBy: string;
  }): Promise<CheckpointMigrationResult> {
    const checkpoint = await this.checkpoints.findBySessionId(input.sessionId);
    if (!checkpoint) {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        'No existe checkpoint para el sessionId dado',
        { sessionId: input.sessionId },
      );
    }

    // Check 1 (11.4): el checkpoint no está en estado terminal.
    if (isTerminalCheckpointStatus(checkpoint.status)) {
      throw new SimplificaDomainException(
        'CHECKPOINT_TERMINAL',
        `El checkpoint está en estado terminal '${checkpoint.status}', no se puede migrar`,
        { sessionId: input.sessionId, status: checkpoint.status },
      );
    }

    // Check 2 (11.4): el nodeId actual del checkpoint existe como clave en
    // la nueva versión del MISMO flowId — nunca se inventa un nodo
    // equivalente ni se cambia de flowId acá (16.13: solo targetFlowVersion).
    const targetFlow = await this.flowCatalog.findByFlowIdAndVersion(
      checkpoint.flowId,
      input.targetFlowVersion,
    );
    if (!targetFlow) {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        `No existe la versión ${input.targetFlowVersion} del flujo '${checkpoint.flowId}'`,
        {
          flowId: checkpoint.flowId,
          targetFlowVersion: input.targetFlowVersion,
        },
      );
    }
    if (!this.definitionHasNode(targetFlow.definition, checkpoint.nodeId)) {
      throw new SimplificaDomainException(
        'VALIDATION_ERROR',
        `El nodo actual '${checkpoint.nodeId}' no existe en la versión ${input.targetFlowVersion} del flujo`,
        {
          flowId: checkpoint.flowId,
          nodeId: checkpoint.nodeId,
          targetFlowVersion: input.targetFlowVersion,
        },
      );
    }

    const fromFlowVersion = checkpoint.flowVersion;
    const outcome = await this.checkpoints.migrateFlowVersion({
      sessionId: input.sessionId,
      expectedRevision: Number(checkpoint.revision),
      targetFlowVersion: input.targetFlowVersion,
    });

    if (outcome.outcome === 'not_found') {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        'No existe checkpoint para el sessionId dado',
        { sessionId: input.sessionId },
      );
    }
    if (outcome.outcome === 'terminal') {
      throw new SimplificaDomainException(
        'CHECKPOINT_TERMINAL',
        `El checkpoint pasó a estado terminal '${outcome.currentStatus}' antes de aplicar la migración`,
        { sessionId: input.sessionId, status: outcome.currentStatus },
      );
    }
    if (outcome.outcome === 'conflict') {
      throw new SimplificaDomainException(
        'REVISION_CONFLICT',
        'La revisión del checkpoint cambió antes de aplicar la migración',
        {
          sessionId: input.sessionId,
          currentRevision: outcome.currentRevision,
        },
      );
    }

    // Check 3 (11.4): la migración es su propio evento auditable
    // (quién/cuándo/de qué versión a cuál), no una actualización silenciosa.
    await this.adminAudit.record({
      actionType: 'flow_migration',
      sessionId: input.sessionId,
      performedBy: input.performedBy,
      fromVersion: fromFlowVersion,
      toVersion: input.targetFlowVersion,
      reason: input.reason,
    });

    return {
      revision: Number(outcome.row.revision),
      flowVersion: outcome.row.flowVersion,
    };
  }

  private definitionHasNode(definition: unknown, nodeId: string): boolean {
    if (
      typeof definition !== 'object' ||
      definition === null ||
      Array.isArray(definition)
    ) {
      return false;
    }
    return Object.prototype.hasOwnProperty.call(definition, nodeId);
  }
}
