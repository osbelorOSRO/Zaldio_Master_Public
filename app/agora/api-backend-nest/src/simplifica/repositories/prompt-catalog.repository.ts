import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

export type PromptCatalogRow = {
  promptCatalogId: string;
  promptId: string;
  version: number;
  content: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type PromptCatalogStatusRow = {
  promptCatalogId: string;
  promptId: string;
  status: string;
};

const COLUMNS = `
  prompt_catalog_id AS "promptCatalogId",
  prompt_id AS "promptId",
  version,
  content,
  status,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

/**
 * Catálogo de prompts versionado (sección 11.2.1 / TASK-055, migración
 * 20260722000300). Tabla cruda sin `model` Prisma — mismo patrón que
 * `simplifica_text_catalog` / `simplifica_flow_catalog`.
 */
@Injectable()
export class SimplificaPromptCatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Filas reales de una versión del catálogo (sección 16.7). */
  async findByVersion(version: number): Promise<PromptCatalogRow[]> {
    return this.prisma.$queryRawUnsafe<PromptCatalogRow[]>(
      `SELECT ${COLUMNS} FROM simplifica_prompt_catalog
       WHERE version = $1
       ORDER BY prompt_id ASC`,
      version,
    );
  }

  /** Fila puntual (prompt_id, version). */
  async findByPromptIdAndVersion(
    promptId: string,
    version: number,
  ): Promise<PromptCatalogRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<PromptCatalogRow[]>(
      `SELECT ${COLUMNS} FROM simplifica_prompt_catalog
       WHERE prompt_id = $1 AND version = $2
       LIMIT 1`,
      promptId,
      version,
    );
    return rows[0] ?? null;
  }

  /** Estados de todas las filas de una versión — usado por el validador de ciclo de vida. */
  async findStatusesByVersion(
    version: number,
  ): Promise<PromptCatalogStatusRow[]> {
    return this.prisma.$queryRawUnsafe<PromptCatalogStatusRow[]>(
      `SELECT prompt_catalog_id AS "promptCatalogId", prompt_id AS "promptId", status
       FROM simplifica_prompt_catalog
       WHERE version = $1`,
      version,
    );
  }

  /**
   * Transición masiva de estado para una versión (todas las filas de esa
   * versión cambian juntas — mismo criterio que
   * `SimplificaFlowCatalogRepository.transitionVersion`).
   */
  async transitionVersion(
    version: number,
    fromStatus: string,
    toStatus: string,
  ): Promise<number> {
    const result = await this.prisma.$executeRawUnsafe(
      `UPDATE simplifica_prompt_catalog
       SET status = $3, updated_at = now()
       WHERE version = $1 AND status = $2`,
      version,
      fromStatus,
      toStatus,
    );
    return Number(result);
  }

  /** Última versión con TODAS sus filas en `published` (sección 11.2). */
  async findLatestPublishedVersion(): Promise<number | null> {
    const rows = await this.prisma.$queryRawUnsafe<{ version: number }[]>(
      `SELECT MAX(version) AS version FROM simplifica_prompt_catalog WHERE status = 'published'`,
    );
    return rows[0]?.version ?? null;
  }

  async countAll(): Promise<number> {
    const rows = await this.prisma.$queryRawUnsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM simplifica_prompt_catalog`,
    );
    return rows[0]?.count ?? 0;
  }
}
