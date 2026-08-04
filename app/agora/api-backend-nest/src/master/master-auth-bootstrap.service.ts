// nestjs-doctor-ignore-file performance/no-unused-providers -- servicio de bootstrap OnModuleInit; Nest lo invoca por su ciclo de vida, no por inyección de otro provider
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import {
  MASTER_ROLE_PERMISSION_MATRIX,
  SUPERADMIN_USERNAME,
} from './master-bootstrap-access.constants';
import { generarTokenUnico, expiracionEn } from '../accesos/shared/token-utils';
import { MasterAuthBootstrapRepository } from './repositories/master-auth-bootstrap.repository';
import { MasterVaultService } from './master-vault.service';

const SUPERADMIN_INVITATION_VAULT_PATH =
  'secret/data/master/bootstrap/superadmin-invitation';

@Injectable()
export class MasterAuthBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(MasterAuthBootstrapService.name);

  constructor(
    private readonly repo: MasterAuthBootstrapRepository,
    private readonly config: ConfigService,
    private readonly vault: MasterVaultService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedMasterRoles();

    const roleId = await this.ensureSuperadminRole();
    const invitation = await this.ensureSuperadminUser(roleId);

    if (invitation) {
      if (invitation.generated) {
        // Token autogenerado: el operador no tiene otra forma de conocerlo.
        // Se emite UNA vez en bootstrap y se escribe en Vault, no en logs —
        // los logs suelen vivir mas tiempo (agregadores, retention) que la
        // validez del token, y con acceso mas amplio que quien deberia poder
        // provisionar un superadmin. En prod definir
        // MASTER_SUPERADMIN_INVITATION_TOKEN para evitar incluso esto.
        await this.vault.writeSecret(SUPERADMIN_INVITATION_VAULT_PATH, {
          token: invitation.token,
          generatedAt: new Date().toISOString(),
          expiresAt: invitation.expiresAt.toISOString(),
        });
        this.logger.warn(
          `Superadmin master preregistrado username=${SUPERADMIN_USERNAME}; invitationToken autogenerado (válido 24h), almacenado en Vault (${SUPERADMIN_INVITATION_VAULT_PATH}); no se registra en logs`,
        );
      } else {
        this.logger.log(
          `Superadmin master preregistrado username=${SUPERADMIN_USERNAME} (invitationToken provisto por entorno; no se registra en logs)`,
        );
      }
      return;
    }

    this.logger.log(
      `Superadmin master verificado username=${SUPERADMIN_USERNAME}`,
    );
  }

  private async ensurePermission(nombre: string): Promise<number> {
    const existingId = await this.repo.findPermissionIdByName(nombre);
    if (existingId) {
      return existingId;
    }

    const createdId = await this.repo.insertPermission(nombre);
    if (!createdId) {
      throw new Error(`No se pudo crear el permiso ${nombre}`);
    }
    return createdId;
  }

  private async ensureRole(nombre: string): Promise<number> {
    const existingId = await this.repo.findRoleIdByName(nombre);
    if (existingId) {
      return existingId;
    }

    const createdId = await this.repo.insertRole(nombre);
    if (!createdId) {
      throw new Error(`No se pudo crear el rol ${nombre}`);
    }
    return createdId;
  }

  private async ensureRolePermission(
    roleId: number,
    permissionId: number,
  ): Promise<void> {
    await this.repo.upsertRolePermission(roleId, permissionId);
  }

  /**
   * Crea/reemplaza los roles de master (superadmin, operador) con
   * EXACTAMENTE el catálogo de permisos actual — no solo agrega, también
   * quita lo que sobra. Necesario porque master heredó al principio la
   * matriz de tenant (agente/supervisor + permisos de ventas/agenda que no
   * aplican acá); sin este reemplazo esos residuos quedan pegados para
   * siempre (ensureRolePermission nunca borraba, solo insertaba).
   */
  private async seedMasterRoles(): Promise<void> {
    for (const role of MASTER_ROLE_PERMISSION_MATRIX) {
      const roleId = await this.ensureRole(role.name);
      await this.repo.deleteRolePermissionsByRole(roleId);
      for (const permissionName of role.permissions) {
        const permissionId = await this.ensurePermission(permissionName);
        await this.ensureRolePermission(roleId, permissionId);
      }
    }

    await this.removeObsoleteRoles();
    await this.removeOrphanPermissions();
  }

  /** Elimina roles que ya no están en la matriz vigente, solo si ningún usuario los tiene asignado. */
  private async removeObsoleteRoles(): Promise<void> {
    const vigentes = MASTER_ROLE_PERMISSION_MATRIX.map((r) => r.name);
    const obsoletos = await this.repo.findRolesNotIn(vigentes);
    for (const rol of obsoletos) {
      const enUso = await this.repo.countUsersByRole(rol.id);
      if (enUso > 0) {
        this.logger.warn(
          `Rol obsoleto '${rol.nombre}' no se elimina: tiene usuarios asignados`,
        );
        continue;
      }
      await this.repo.deleteRolePermissionsByRole(rol.id);
      await this.repo.deleteRole(rol.id);
      this.logger.log(`Rol obsoleto '${rol.nombre}' eliminado`);
    }
  }

  /** Elimina permisos que no están en el catálogo vigente y no los usa ningún rol. */
  private async removeOrphanPermissions(): Promise<void> {
    const vigentes = MASTER_ROLE_PERMISSION_MATRIX.flatMap(
      (r) => r.permissions as readonly string[],
    );
    await this.repo.deleteOrphanPermissions(vigentes);
  }

  private async ensureSuperadminRole(): Promise<number> {
    const roleId = await this.ensureRole('superadmin');
    return roleId;
  }

  private async getInvitationToken(): Promise<{
    token: string;
    generated: boolean;
  }> {
    const configured = this.config.get<string>(
      'MASTER_SUPERADMIN_INVITATION_TOKEN',
    );
    if (configured && configured.trim()) {
      return { token: configured.trim().toUpperCase(), generated: false };
    }

    const generated = (await generarTokenUnico()).plain;
    this.logger.warn(
      `MASTER_SUPERADMIN_INVITATION_TOKEN no definido; se generó uno temporal para ${SUPERADMIN_USERNAME}`,
    );
    return { token: generated, generated: true };
  }

  private async ensureSuperadminUser(
    roleId: number,
  ): Promise<{ token: string; generated: boolean; expiresAt: Date } | null> {
    const username = SUPERADMIN_USERNAME;
    const { token: invitationToken, generated } =
      await this.getInvitationToken();
    const invitationHash = await bcrypt.hash(invitationToken, 10);
    const invitationExpiresAt = expiracionEn(24);

    const usuario = await this.repo.findUserByUsername(username);

    if (!usuario) {
      await this.repo.insertSuperadminUser({
        username,
        roleId,
        invitationHash,
        invitationExpiresAt,
      });
      return {
        token: invitationToken,
        generated,
        expiresAt: invitationExpiresAt,
      };
    }

    if (!usuario.password || usuario.password.trim() === '') {
      await this.repo.reinviteUser({
        id: usuario.id,
        roleId,
        invitationHash,
        invitationExpiresAt,
      });
      return {
        token: invitationToken,
        generated,
        expiresAt: invitationExpiresAt,
      };
    }

    await this.repo.markUserProtected({ id: usuario.id, roleId });

    return null;
  }
}
