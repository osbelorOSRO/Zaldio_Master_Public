import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

export type FlowCatalogRow = {
  flowCatalogId: string;
  flowId: string;
  version: number;
  definition: unknown;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type FlowCatalogStatusRow = {
  flowCatalogId: string;
  flowId: string;
  status: string;
};

const COLUMNS = `
  flow_catalog_id AS "flowCatalogId",
  flow_id AS "flowId",
  version,
  definition,
  status,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

/**
 * Catálogo de flujos versionado (sección 11.2.1 / TASK-055, migración
 * 20260722000200). Tabla cruda sin `model` Prisma — mismo patrón que
 * `simplifica_text_catalog`. `definition` se trata como JSON opaco: el
 * único contrato que este repositorio impone es que sus claves de primer
 * nivel sean los `nodeId` del flujo (usado por la migración manual de hilo,
 * sección 11.4/16.13).
 */
@Injectable()
export class SimplificaFlowCatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Filas reales de una versión del catálogo (sección 16.7). */
  async findByVersion(version: number): Promise<FlowCatalogRow[]> {
    return this.prisma.$queryRawUnsafe<FlowCatalogRow[]>(
      `SELECT ${COLUMNS} FROM simplifica_flow_catalog
       WHERE version = $1
       ORDER BY flow_id ASC`,
      version,
    );
  }

  /** Fila puntual (flow_id, version) — usada por la migración manual de hilo (11.4). */
  async findByFlowIdAndVersion(
    flowId: string,
    version: number,
  ): Promise<FlowCatalogRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<FlowCatalogRow[]>(
      `SELECT ${COLUMNS} FROM simplifica_flow_catalog
       WHERE flow_id = $1 AND version = $2
       LIMIT 1`,
      flowId,
      version,
    );
    return rows[0] ?? null;
  }

  /** Estados de todas las filas de una versión — usado por el validador de ciclo de vida. */
  async findStatusesByVersion(
    version: number,
  ): Promise<FlowCatalogStatusRow[]> {
    return this.prisma.$queryRawUnsafe<FlowCatalogStatusRow[]>(
      `SELECT flow_catalog_id AS "flowCatalogId", flow_id AS "flowId", status
       FROM simplifica_flow_catalog
       WHERE version = $1`,
      version,
    );
  }

  /**
   * Transición masiva de estado para una versión (todas las filas de esa
   * versión cambian juntas — sección 11: la publicación/rollback es por
   * versión de catálogo, no por fila individual). El WHERE incluye
   * `status = fromStatus` como salvaguarda ante modificación concurrente:
   * el número de filas afectadas puede compararse contra el total esperado
   * por el llamador.
   */
  async transitionVersion(
    version: number,
    fromStatus: string,
    toStatus: string,
  ): Promise<number> {
    const result = await this.prisma.$executeRawUnsafe(
      `UPDATE simplifica_flow_catalog
       SET status = $3, updated_at = now()
       WHERE version = $1 AND status = $2`,
      version,
      fromStatus,
      toStatus,
    );
    return Number(result);
  }

  /**
   * Última versión con TODAS sus filas en `published` (sección 11.2,
   * fallback de rollback: "los próximos bootstraps caen a la última
   * versión published no retirada"). Por construcción, publish/rollback
   * transicionan la versión completa junta, así que basta con el máximo
   * de version entre filas `published` — no puede haber una versión con
   * filas mixtas published/no-published bajo este mecanismo.
   */
  async findLatestPublishedVersion(): Promise<number | null> {
    const rows = await this.prisma.$queryRawUnsafe<{ version: number }[]>(
      `SELECT MAX(version) AS version FROM simplifica_flow_catalog WHERE status = 'published'`,
    );
    return rows[0]?.version ?? null;
  }

  async countAll(): Promise<number> {
    const rows = await this.prisma.$queryRawUnsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM simplifica_flow_catalog`,
    );
    return rows[0]?.count ?? 0;
  }
}
