import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

export type TextCatalogRow = {
  textCatalogId: string;
  textId: string;
  version: number;
  content: string;
  channel: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type TextCatalogStatusRow = {
  textCatalogId: string;
  textId: string;
  status: string;
};

const COLUMNS = `
  text_catalog_id AS "textCatalogId",
  text_id AS "textId",
  version,
  content,
  channel,
  status,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

/**
 * Catálogo de textos versionado (TASK-096, migración 20260719000800). Tabla
 * cruda sin `model` Prisma — mismo patrón que el resto de las tablas
 * SIMPLIFICA. Lectura ya cubierta desde TASK-096; los métodos de
 * transición de estado (ciclo de la sección 11) se agregan en TASK-055/056
 * (Etapa 11), reutilizados por `SimplificaLifecycleService` junto con los
 * de flujo y prompt.
 */
@Injectable()
export class SimplificaTextCatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Filas reales de una versión del catálogo (sección 16.7). No filtra por
   * `status`: un hilo con checkpoint ya creado ve las filas de la versión que
   * fijó aunque esa versión haya pasado a deprecated/rolled_back después
   * (sección 11.3, retención). Si `channel` viene, devuelve los textos de ese
   * canal más los comunes (`channel IS NULL`); si no, todas las filas de la
   * versión.
   */
  async findByVersion(
    version: number,
    channel?: string | null,
  ): Promise<TextCatalogRow[]> {
    if (channel === undefined || channel === null) {
      return this.prisma.$queryRawUnsafe<TextCatalogRow[]>(
        `SELECT ${COLUMNS} FROM simplifica_text_catalog
         WHERE version = $1
         ORDER BY text_id ASC`,
        version,
      );
    }
    return this.prisma.$queryRawUnsafe<TextCatalogRow[]>(
      `SELECT ${COLUMNS} FROM simplifica_text_catalog
       WHERE version = $1 AND (channel = $2 OR channel IS NULL)
       ORDER BY text_id ASC`,
      version,
      channel,
    );
  }

  /** Estados de todas las filas de una versión — usado por el validador de ciclo de vida. */
  async findStatusesByVersion(
    version: number,
  ): Promise<TextCatalogStatusRow[]> {
    return this.prisma.$queryRawUnsafe<TextCatalogStatusRow[]>(
      `SELECT text_catalog_id AS "textCatalogId", text_id AS "textId", status
       FROM simplifica_text_catalog
       WHERE version = $1`,
      version,
    );
  }

  /**
   * Transición masiva de estado para una versión (todas las filas de esa
   * versión cambian juntas — sección 11: la publicación/rollback es por
   * versión de catálogo, no por fila individual). El WHERE incluye
   * `status = fromStatus` como salvaguarda ante modificación concurrente.
   */
  async transitionVersion(
    version: number,
    fromStatus: string,
    toStatus: string,
  ): Promise<number> {
    const result = await this.prisma.$executeRawUnsafe(
      `UPDATE simplifica_text_catalog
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
      `SELECT MAX(version) AS version FROM simplifica_text_catalog WHERE status = 'published'`,
    );
    return rows[0]?.version ?? null;
  }

  async countAll(): Promise<number> {
    const rows = await this.prisma.$queryRawUnsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM simplifica_text_catalog`,
    );
    return rows[0]?.count ?? 0;
  }
}
