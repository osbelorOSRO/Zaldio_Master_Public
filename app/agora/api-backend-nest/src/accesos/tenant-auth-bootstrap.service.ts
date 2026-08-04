// nestjs-doctor-ignore-file performance/no-unused-providers -- servicio de bootstrap OnModuleInit; Nest lo invoca por su ciclo de vida, no por inyección de otro provider
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import {
  AUTH_MANAGED_PERMISSION_NAMES,
  AUTH_ROLE_PERMISSION_MATRIX,
  SUPERADMIN_USERNAME,
} from '../auth/bootstrap-access.constants';
import { expiracionEn, generarTokenUnico } from './shared/token-utils';
import { TenantAuthBootstrapRepository } from './repositories/tenant-auth-bootstrap.repository';
import {
  IVaultGateway,
  VAULT_GATEWAY,
} from '../auth/interfaces/vault-gateway.interface';

const SUPERADMIN_INVITATION_VAULT_PATH =
  'secret/data/bootstrap/superadmin-invitation';

/**
 * Bootstrap de autenticación para la BD operativa del tenant.
 *
 * Crea el primer rol superadmin, siembra permisos base y deja un usuario
 * preregistrado listo para completar el flujo de registro.
 */
@Injectable()
export class TenantAuthBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(TenantAuthBootstrapService.name);

  constructor(
    private readonly repo: TenantAuthBootstrapRepository,
    private readonly config: ConfigService,
    @Inject(VAULT_GATEWAY) private readonly vault: IVaultGateway,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedRolesAndPermissions();
    const roleId = await this.ensureRole('superadmin');

    const invitation = await this.ensureSuperadminUser(roleId);
    if (invitation) {
      if (invitation.generated) {
        // Token autogenerado: el operador no tiene otra forma de conocerlo.
        // Se emite UNA vez en bootstrap y se escribe en Vault, no en logs —
        // los logs suelen vivir mas tiempo (agregadores, retention) que la
        // validez del token, y con acceso mas amplio que quien deberia poder
        // provisionar un superadmin. En prod definir
        // TENANT_SUPERADMIN_INVITATION_TOKEN para evitar incluso esto.
        await this.vault.writeSecret(SUPERADMIN_INVITATION_VAULT_PATH, {
          token: invitation.token,
          generatedAt: new Date().toISOString(),
          expiresAt: invitation.expiresAt.toISOString(),
        });
        this.logger.warn(
          `Superadmin tenant preregistrado username=${SUPERADMIN_USERNAME}; invitationToken autogenerado (válido 24h), almacenado en Vault (${SUPERADMIN_INVITATION_VAULT_PATH}); no se registra en logs`,
        );
      } else {
        this.logger.log(
          `Superadmin tenant preregistrado username=${SUPERADMIN_USERNAME} (invitationToken provisto por entorno; no se registra en logs)`,
        );
      }
      return;
    }

    this.logger.log(
      `Superadmin tenant verificado username=${SUPERADMIN_USERNAME}`,
    );
  }

  private async seedRolesAndPermissions(): Promise<void> {
    const permissionIds = new Map<string, number>();
    for (const permissionName of AUTH_MANAGED_PERMISSION_NAMES) {
      permissionIds.set(
        permissionName,
        await this.ensurePermission(permissionName),
      );
    }

    for (const roleDefinition of AUTH_ROLE_PERMISSION_MATRIX) {
      const roleId = await this.ensureRole(roleDefinition.name);
      const desiredPermissionNames = new Set(roleDefinition.permissions);

      for (const permissionName of roleDefinition.permissions) {
        const permissionId = permissionIds.get(permissionName);
        if (!permissionId) continue;
        await this.ensureRolePermission(roleId, permissionId);
      }

      const currentPermissions = await this.repo.findRolePermissionsByNames(
        roleId,
        AUTH_MANAGED_PERMISSION_NAMES,
      );
      const stalePermissionIds = currentPermissions
        .filter(
          ({ permiso }) => !desiredPermissionNames.has(permiso.nombre as any),
        )
        .map(({ permiso_id }) => permiso_id);

      if (stalePermissionIds.length > 0) {
        await this.repo.deleteRolePermissions(roleId, stalePermissionIds);
      }
    }
  }

  private async ensurePermission(nombre: string): Promise<number> {
    const existing = await this.repo.findPermisoIdByNombre(nombre);
    if (existing) {
      return existing.id;
    }

    const created = await this.repo.createPermiso(nombre);
    return created.id;
  }

  private async ensureRole(nombre: string): Promise<number> {
    const existing = await this.repo.findRolIdByNombre(nombre);
    if (existing) {
      return existing.id;
    }

    const created = await this.repo.createRol(nombre);
    return created.id;
  }

  private async ensureRolePermission(
    roleId: number,
    permissionId: number,
  ): Promise<void> {
    const existing = await this.repo.findRolPermiso(roleId, permissionId);
    if (existing) {
      return;
    }

    await this.repo.createRolPermiso(roleId, permissionId);
  }

  private async getInvitationToken(): Promise<{
    token: string;
    generated: boolean;
  }> {
    const configured = this.config.get<string>(
      'TENANT_SUPERADMIN_INVITATION_TOKEN',
    );
    if (configured && configured.trim()) {
      return { token: configured.trim().toUpperCase(), generated: false };
    }

    const generated = (await generarTokenUnico()).plain;
    this.logger.warn(
      `TENANT_SUPERADMIN_INVITATION_TOKEN no definido; se generó uno temporal para ${SUPERADMIN_USERNAME}`,
    );
    return { token: generated, generated: true };
  }

  private async ensureSuperadminUser(
    roleId: number,
  ): Promise<{ token: string; generated: boolean; expiresAt: Date } | null> {
    // Si ya existe algún usuario con rol superadmin (ej: aprovisionado por master), no crear otro
    const anySuperadmin = await this.repo.findAnySuperadmin(roleId);
    if (anySuperadmin) {
      this.logger.log(
        `Superadmin ya existe (username=${anySuperadmin.username}) — omitiendo bootstrap`,
      );
      return null;
    }

    const username = SUPERADMIN_USERNAME;
    const { token: invitationToken, generated } =
      await this.getInvitationToken();
    const invitationHash = await bcrypt.hash(invitationToken, 10);
    const invitationExpiresAt = expiracionEn(24);

    const existing = await this.repo.findUsuarioBootstrapFields(username);

    if (!existing) {
      await this.repo.createSuperadminUsuario({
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

    if (!existing.password || existing.password.trim() === '') {
      await this.repo.reinviteSuperadminUsuario(existing.id, {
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

    await this.repo.reaffirmSuperadminUsuario(existing.id, roleId);

    return null;
  }
}
