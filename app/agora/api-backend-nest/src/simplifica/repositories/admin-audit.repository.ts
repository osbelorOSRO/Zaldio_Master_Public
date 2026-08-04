import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaAdminAuditActionType } from '../constants/artifact.constants';

export type AdminAuditRow = {
  auditId: string;
  actionType: SimplificaAdminAuditActionType;
  sessionId: string | null;
  performedBy: string;
  fromVersion: number | null;
  toVersion: number | null;
  reason: string | null;
  createdAt: Date;
};

const COLUMNS = `
  audit_id AS "auditId",
  action_type AS "actionType",
  session_id AS "sessionId",
  performed_by AS "performedBy",
  from_version AS "fromVersion",
  to_version AS "toVersion",
  reason,
  created_at AS "createdAt"
`;

/**
 * Auditoría de acciones administrativas (sección 16.14, migración
 * 20260722000400). Solo-inserción/lectura — nunca se actualiza ni se borra
 * una fila de auditoría. Distinto del decision record
 * (`simplifica_decisions`): este es por-acción-administrativa-humana
 * (publicar/revertir un artefacto, migrar un hilo puntual), nunca lo
 * escribe el motor ni el Orquestador de SIMPLIFICA.
 */
@Injectable()
export class SimplificaAdminAuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    actionType: SimplificaAdminAuditActionType;
    sessionId?: string | null;
    performedBy: string;
    fromVersion?: number | null;
    toVersion?: number | null;
    reason?: string | null;
  }): Promise<AdminAuditRow> {
    const rows = await this.prisma.$queryRawUnsafe<AdminAuditRow[]>(
      `INSERT INTO simplifica_admin_audit (
         action_type, session_id, performed_by, from_version, to_version, reason
       ) VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${COLUMNS}`,
      input.actionType,
      input.sessionId ?? null,
      input.performedBy,
      input.fromVersion ?? null,
      input.toVersion ?? null,
      input.reason ?? null,
    );
    return rows[0];
  }

  /** Historial de una sesión (hilo) — auditoría de sus migraciones manuales (11.4). */
  async findBySessionId(sessionId: string): Promise<AdminAuditRow[]> {
    return this.prisma.$queryRawUnsafe<AdminAuditRow[]>(
      `SELECT ${COLUMNS} FROM simplifica_admin_audit
       WHERE session_id = $1
       ORDER BY created_at DESC`,
      sessionId,
    );
  }
}
