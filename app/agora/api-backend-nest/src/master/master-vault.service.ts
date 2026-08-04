import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Vault from 'node-vault';

/**
 * Fork de VaultService para master: usa su propio AppRole
 * (MASTER_VAULT_ROLE_ID/SECRET_ID) y sus propios paths de secretos
 * (secret/data/master/*), nunca los de tenant.
 */
@Injectable()
export class MasterVaultService {
  private readonly logger = new Logger(MasterVaultService.name);
  private readonly endpoint: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private vault: any;
  private tokenExpiresAt = 0;

  constructor(private readonly config: ConfigService) {
    this.endpoint = config.get<string>('VAULT_ADDR') ?? 'http://vault:8200';
  }

  private async authenticate(): Promise<string> {
    const roleId = this.config.get<string>('MASTER_VAULT_ROLE_ID');
    const secretId = this.config.get<string>('MASTER_VAULT_SECRET_ID');

    if (!roleId || !secretId) {
      throw new Error(
        'MASTER_VAULT_ROLE_ID o MASTER_VAULT_SECRET_ID no están definidos',
      );
    }

    const tempVault = Vault({ endpoint: this.endpoint });

    this.logger.log('Autenticando con Vault AppRole (master)...');
    const response = await tempVault.approleLogin({
      role_id: roleId,
      secret_id: secretId,
    });

    if (!response.auth || !response.auth.client_token) {
      throw new Error('No se pudo obtener token de Vault');
    }

    this.tokenExpiresAt = Date.now() + response.auth.lease_duration * 1000;
    this.logger.log('Autenticación exitosa con Vault (master)');

    return response.auth.client_token;
  }

  private async getValidToken(): Promise<string> {
    if (Date.now() >= this.tokenExpiresAt - 300000) {
      return await this.authenticate();
    }

    if (this.vault && this.vault.token) {
      return this.vault.token;
    }

    return await this.authenticate();
  }

  async getSecretField(path: string, field: string): Promise<string> {
    try {
      const token = await this.getValidToken();

      this.vault = Vault({ endpoint: this.endpoint, token });

      this.logger.debug(`Leyendo secreto de Vault (master): ${path}`);
      const secret = await this.vault.read(path);

      if (
        !secret ||
        !secret.data ||
        !secret.data.data ||
        !secret.data.data[field]
      ) {
        throw new Error(`Vault no contiene el campo ${field} en path ${path}`);
      }

      return secret.data.data[field];
    } catch (error) {
      this.logger.error(
        `Error obteniendo secreto de Vault (master): ${path}.${field}`,
      );
      throw error;
    }
  }

  getSecretKey(path: string): Promise<string> {
    return this.getSecretField(path, 'key');
  }

  async writeSecret(path: string, data: Record<string, string>): Promise<void> {
    try {
      const token = await this.getValidToken();
      this.vault = Vault({ endpoint: this.endpoint, token });
      this.logger.debug(`Escribiendo secreto en Vault (master): ${path}`);
      await this.vault.write(path, { data });
    } catch (error) {
      this.logger.error(`Error escribiendo secreto en Vault (master): ${path}`);
      throw error;
    }
  }
}
