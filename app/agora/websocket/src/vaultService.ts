import Vault from 'node-vault';
import { logger } from './logger.js';

export interface VaultServiceOptions {
  /** Nombre de la env var con el role_id del AppRole (default: VAULT_ROLE_ID). */
  roleIdEnv?: string;
  /** Nombre de la env var con el secret_id del AppRole (default: VAULT_SECRET_ID). */
  secretIdEnv?: string;
}

export class VaultService {
  private endpoint: string;
  private vault: any;
  private tokenExpiresAt = 0;
  private readonly roleIdEnv: string;
  private readonly secretIdEnv: string;

  constructor(options: VaultServiceOptions = {}) {
    this.endpoint = process.env.VAULT_ADDR || 'http://vault:8200';
    this.roleIdEnv = options.roleIdEnv ?? 'VAULT_ROLE_ID';
    this.secretIdEnv = options.secretIdEnv ?? 'VAULT_SECRET_ID';
  }

  private async authenticate(): Promise<string> {
    const roleId = process.env[this.roleIdEnv];
    const secretId = process.env[this.secretIdEnv];

    if (!roleId || !secretId) {
      throw new Error(`${this.roleIdEnv} o ${this.secretIdEnv} no están definidos en las variables de entorno`);
    }

    const tempVault = Vault({ endpoint: this.endpoint });

    logger.info('Autenticando con AppRole en Vault');
    const response = await tempVault.approleLogin({ role_id: roleId, secret_id: secretId });

    if (!response.auth || !response.auth.client_token) {
      throw new Error('No se pudo obtener token de Vault');
    }

    this.tokenExpiresAt = Date.now() + response.auth.lease_duration * 1000;
    logger.info('Autenticación exitosa con Vault');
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

  async getSecretKey(path: string, field: string): Promise<string> {
    try {
      const token = await this.getValidToken();
      this.vault = Vault({ endpoint: this.endpoint, token });

      logger.debug('Leyendo clave de Vault', { path });
      const secret = await this.vault.read(path);

      if (!secret?.data?.data?.[field]) {
        throw new Error(`La respuesta de Vault no contiene el campo "${field}" en path ${path}`);
      }
      return secret.data.data[field];
    } catch (error) {
      logger.error('Error obteniendo clave en Vault', { path, error: String(error) });
      throw error;
    }
  }
}
