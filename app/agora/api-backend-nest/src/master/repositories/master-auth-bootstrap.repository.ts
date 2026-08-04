import { Injectable } from '@nestjs/common';
import { MasterDatabaseService } from '../master-database.service';

export type MasterAuthBootstrapUserRow = {
  id: number;
  password: string;
  token_2fa: string;
  rol_id: number | null;
  invitation_token: string | null;
  invitation_expires_at: Date | null;
  protegido: boolean;
  cancelado: boolean;
};

@Injectable()
export class MasterAuthBootstrapRepository {
  constructor(private readonly db: MasterDatabaseService) {}

  async findPermissionIdByName(nombre: string): Promise<number | undefined> {
    const result = await this.db.query<{ id: number }>(
      `
        SELECT id
        FROM permiso
        WHERE nombre = $1
        LIMIT 1
      `,
      [nombre],
    );
    return result.rows[0]?.id;
  }

  async insertPermission(nombre: string): Promise<number | undefined> {
    const result = await this.db.query<{ id: number }>(
      `
        INSERT INTO permiso (nombre)
        VALUES ($1)
        RETURNING id;
      `,
      [nombre],
    );
    return result.rows[0]?.id;
  }

  async findRoleIdByName(nombre: string): Promise<number | undefined> {
    const result = await this.db.query<{ id: number }>(
      `
        SELECT id
        FROM rol
        WHERE nombre = $1
        LIMIT 1
      `,
      [nombre],
    );
    return result.rows[0]?.id;
  }

  async insertRole(nombre: string): Promise<number | undefined> {
    const result = await this.db.query<{ id: number }>(
      `
        INSERT INTO rol (nombre)
        VALUES ($1)
        RETURNING id;
      `,
      [nombre],
    );
    return result.rows[0]?.id;
  }

  async upsertRolePermission(
    roleId: number,
    permissionId: number,
  ): Promise<void> {
    await this.db.query(
      `
        INSERT INTO rol_permiso (rol_id, permiso_id)
        SELECT $1, $2
        WHERE NOT EXISTS (
          SELECT 1
          FROM rol_permiso
          WHERE rol_id = $1 AND permiso_id = $2
        );
      `,
      [roleId, permissionId],
    );
  }

  async deleteRolePermissionsByRole(roleId: number): Promise<void> {
    await this.db.query(`DELETE FROM rol_permiso WHERE rol_id = $1`, [roleId]);
  }

  async findRolesNotIn(
    vigentes: string[],
  ): Promise<Array<{ id: number; nombre: string }>> {
    const result = await this.db.query<{ id: number; nombre: string }>(
      `SELECT id, nombre FROM rol WHERE nombre != ALL($1::text[])`,
      [vigentes],
    );
    return result.rows;
  }

  async countUsersByRole(roleId: number): Promise<number> {
    const result = await this.db.query<{ count: string }>(
      `SELECT COUNT(*)::int AS count FROM usuarios WHERE rol_id = $1`,
      [roleId],
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  async deleteRole(roleId: number): Promise<void> {
    await this.db.query(`DELETE FROM rol WHERE id = $1`, [roleId]);
  }

  async deleteOrphanPermissions(vigentes: string[]): Promise<void> {
    await this.db.query(
      `
        DELETE FROM permiso
        WHERE nombre != ALL($1::text[])
          AND id NOT IN (SELECT permiso_id FROM rol_permiso)
      `,
      [vigentes],
    );
  }

  async findUserByUsername(
    username: string,
  ): Promise<MasterAuthBootstrapUserRow | undefined> {
    const result = await this.db.query<MasterAuthBootstrapUserRow>(
      `
        SELECT
          id,
          password,
          token_2fa,
          rol_id,
          invitation_token,
          invitation_expires_at,
          protegido,
          cancelado
        FROM usuarios
        WHERE username = $1
        LIMIT 1
      `,
      [username],
    );
    return result.rows[0];
  }

  async insertSuperadminUser(params: {
    username: string;
    roleId: number;
    invitationHash: string;
    invitationExpiresAt: Date;
  }): Promise<void> {
    await this.db.query(
      `
        INSERT INTO usuarios (
          username,
          password,
          token_2fa,
          rol_id,
          nombre,
          apellido,
          run,
          telefono,
          email,
          invitation_token,
          invitation_expires_at,
          invitation_attempts,
          login_attempts,
          bloqueado,
          cancelado,
          protegido,
          creado_en,
          actualizado_en
        )
        VALUES (
          $1, '', '', $2, '', '', '', '', '', $3, $4, 0, 0, false, false, true, NOW(), NOW()
        )
      `,
      [
        params.username,
        params.roleId,
        params.invitationHash,
        params.invitationExpiresAt,
      ],
    );
  }

  async reinviteUser(params: {
    id: number;
    roleId: number;
    invitationHash: string;
    invitationExpiresAt: Date;
  }): Promise<void> {
    await this.db.query(
      `
        UPDATE usuarios
        SET
          rol_id = $2,
          invitation_token = $3,
          invitation_expires_at = $4,
          invitation_attempts = 0,
          login_attempts = 0,
          bloqueado = false,
          bloqueado_en = NULL,
          cancelado = false,
          protegido = true,
          actualizado_en = NOW()
        WHERE id = $1
      `,
      [
        params.id,
        params.roleId,
        params.invitationHash,
        params.invitationExpiresAt,
      ],
    );
  }

  async markUserProtected(params: {
    id: number;
    roleId: number;
  }): Promise<void> {
    await this.db.query(
      `
        UPDATE usuarios
        SET
          rol_id = $2,
          protegido = true,
          actualizado_en = NOW()
        WHERE id = $1
      `,
      [params.id, params.roleId],
    );
  }
}
