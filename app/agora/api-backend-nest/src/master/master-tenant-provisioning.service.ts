import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import { generateKeyPairSync, randomBytes } from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import Vault from 'node-vault';
import {
  PendingMigration,
  TenantDatabaseProvisioningGateway,
} from './gateways/tenant-database-provisioning.gateway';

type ProvisionTenantDatabaseInput = {
  tenantId: string;
  databaseName: string;
};

type MasterDbLocation = {
  host: string | null;
  port: number | null;
  username: string | null;
  adminUsername: string;
  invitationToken: string;
};

@Injectable()
export class MasterTenantProvisioningService {
  private readonly logger = new Logger(MasterTenantProvisioningService.name);
  private readonly maintenanceDbName: string;
  private readonly migrationsRoot: string;
  private readonly vaultAddr: string;
  private readonly masterVaultRoleId: string;
  private readonly masterVaultSecretId: string;

  constructor(
    private readonly config: ConfigService,
    private readonly gateway: TenantDatabaseProvisioningGateway,
  ) {
    this.maintenanceDbName =
      this.config.get<string>('MASTER_DATABASE_MAINTENANCE_DB') || 'postgres';
    this.migrationsRoot = path.resolve(process.cwd(), 'prisma/migrations');
    this.vaultAddr =
      this.config.get<string>('VAULT_ADDR') ?? 'http://vault:8200';
    this.masterVaultRoleId =
      this.config.get<string>('MASTER_VAULT_ROLE_ID') ?? '';
    this.masterVaultSecretId =
      this.config.get<string>('MASTER_VAULT_SECRET_ID') ?? '';
  }

  async provisionTenantDatabase(
    input: ProvisionTenantDatabaseInput,
  ): Promise<MasterDbLocation> {
    const databaseName = this.validateDatabaseName(input.databaseName);
    const adminUrl = this.parseConnectionUrl(
      this.config.get<string>('MASTER_DATABASE_URL'),
    );

    const maintenanceUrl = new URL(adminUrl.toString());
    maintenanceUrl.pathname = `/${this.maintenanceDbName}`;

    try {
      const { alreadyExisted } = await this.gateway.ensureDatabaseExists(
        maintenanceUrl.toString(),
        databaseName,
      );
      if (alreadyExisted) {
        this.logger.log(
          `BD interna ya existia tenant=${input.tenantId} db=${databaseName}`,
        );
      } else {
        this.logger.log(
          `BD interna creada tenant=${input.tenantId} db=${databaseName}`,
        );
      }
    } catch (error) {
      throw new InternalServerErrorException(
        `No se pudo crear/probar la BD interna ${databaseName}: ${
          (error as Error)?.message || 'error'
        }`,
      );
    }

    const tenantDbUrl = new URL(adminUrl.toString());
    tenantDbUrl.pathname = `/${databaseName}`;
    await this.applyMigrations(
      tenantDbUrl.toString(),
      input.tenantId,
      databaseName,
    );

    await this.provisionTenantJwtKeys(input.tenantId);

    const { adminUsername, invitationToken } =
      await this.provisionTenantAdminUser(
        input.tenantId,
        tenantDbUrl.toString(),
      );

    return {
      host: adminUrl.hostname || null,
      port: adminUrl.port ? Number(adminUrl.port) : null,
      username: adminUrl.username || null,
      adminUsername,
      invitationToken,
    };
  }

  private async applyMigrations(
    databaseUrl: string,
    tenantId: string,
    databaseName: string,
  ): Promise<void> {
    try {
      const migrations = await this.listMigrationFiles();
      const withSql: PendingMigration[] = await Promise.all(
        migrations.map(async (migration) => ({
          name: migration.name,
          sql: await fs.promises.readFile(migration.filePath, 'utf8'),
        })),
      );

      await this.gateway.applyPendingMigrations(databaseUrl, withSql);

      this.logger.log(
        `Migraciones aplicadas tenant=${tenantId} db=${databaseName}`,
      );
    } catch (error) {
      throw new InternalServerErrorException(
        `No se pudo aplicar esquema a ${databaseName}: ${
          (error as Error)?.message || 'error'
        }`,
      );
    }
  }

  private async listMigrationFiles(): Promise<
    Array<{ name: string; filePath: string }>
  > {
    const rootExists = await fs.promises
      .access(this.migrationsRoot)
      .then(() => true)
      .catch(() => false);
    if (!rootExists) {
      throw new InternalServerErrorException(
        'No existe directorio prisma/migrations',
      );
    }

    const entries = await fs.promises.readdir(this.migrationsRoot, {
      withFileTypes: true,
    });
    const candidates = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => ({
        name: entry.name,
        filePath: path.join(this.migrationsRoot, entry.name, 'migration.sql'),
      }));

    const withExistence = await Promise.all(
      candidates.map(async (entry) => ({
        ...entry,
        exists: await fs.promises
          .access(entry.filePath)
          .then(() => true)
          .catch(() => false),
      })),
    );

    return withExistence
      .filter((entry) => entry.exists)
      .map(({ name, filePath }) => ({ name, filePath }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  }

  private async provisionTenantJwtKeys(tenantId: string): Promise<void> {
    if (!this.masterVaultRoleId || !this.masterVaultSecretId) {
      this.logger.warn(
        `MASTER_VAULT_ROLE_ID/SECRET_ID no configurados — omitiendo generación de claves JWT para tenant=${tenantId}`,
      );
      return;
    }

    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 4096,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const masterVault: any = Vault({ endpoint: this.vaultAddr });
    const auth = await masterVault.approleLogin({
      role_id: this.masterVaultRoleId,
      secret_id: this.masterVaultSecretId,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const vaultClient: any = Vault({
      endpoint: this.vaultAddr,
      token: auth.auth.client_token,
    });

    const basePath = `secret/data/tenants/${tenantId}/jwt`;
    await vaultClient.write(`${basePath}/private`, {
      data: { key: privateKey },
    });
    await vaultClient.write(`${basePath}/public`, { data: { key: publicKey } });

    this.logger.log(
      `Claves JWT RSA generadas y escritas en Vault para tenant=${tenantId}`,
    );
  }

  private async provisionTenantAdminUser(
    tenantId: string,
    databaseUrl: string,
  ): Promise<{ adminUsername: string; invitationToken: string }> {
    const adminUsername = `${firstThreeConsonants(tenantId)}_admin`;
    const token = randomBytes(16).toString('hex');
    const tokenHash = await bcrypt.hash(token, 10);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await this.gateway.seedSuperadminUser(databaseUrl, {
      adminUsername,
      tokenHash,
      expiresAt,
    });

    this.logger.log(
      `Usuario admin semilla creado para tenant=${tenantId} username=${adminUsername}`,
    );

    return { adminUsername, invitationToken: token };
  }

  private parseConnectionUrl(raw?: string | null): URL {
    if (!raw?.trim()) {
      throw new InternalServerErrorException(
        'MASTER_DATABASE_URL no configurado',
      );
    }
    return new URL(raw);
  }

  private validateDatabaseName(value: string): string {
    const normalized = String(value || '').trim();
    if (!/^[a-zA-Z0-9_]+$/.test(normalized)) {
      throw new InternalServerErrorException(
        `Nombre de BD invalido: ${normalized || '<vacio>'}`,
      );
    }
    return normalized;
  }
}

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

const firstThreeConsonants = (tenantId: string): string => {
  const consonants = tenantId
    .toLowerCase()
    .replace(/-/g, '')
    .split('')
    .filter((c) => /^[a-z]$/.test(c) && !VOWELS.has(c));
  return consonants.slice(0, 3).join('');
};
