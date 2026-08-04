import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Vault from 'node-vault';
import { IVaultGateway } from './interfaces/vault-gateway.interface';

@Injectable()
export class VaultService implements IVaultGateway {
  private readonly logger = new Logger(VaultService.name);
  private readonly endpoint: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private vault: any; // node-vault no tiene tipos completos publicados
  private tokenExpiresAt: number = 0;

  constructor(private readonly config: ConfigService) {
    this.endpoint = config.get<string>('VAULT_ADDR') ?? 'http://vault:8200';
  }

  private async authenticate(): Promise<string> {
    const roleId = this.config.get<string>('VAULT_ROLE_ID');
    const secretId = this.config.get<string>('VAULT_SECRET_ID');

    if (!roleId || !secretId) {
      throw new Error('VAULT_ROLE_ID o VAULT_SECRET_ID no están definidos');
    }

    const tempVault = Vault({
      endpoint: this.endpoint,
    });

    this.logger.log('Autenticando con Vault AppRole...');
    const response = await tempVault.approleLogin({
      role_id: roleId,
      secret_id: secretId,
    });

    if (!response.auth || !response.auth.client_token) {
      throw new Error('No se pudo obtener token de Vault');
    }

    this.tokenExpiresAt = Date.now() + response.auth.lease_duration * 1000;
    this.logger.log('Autenticación exitosa con Vault');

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
      const data = await this.readSecretData(path);
      const value = data[field];
      if (!value) {
        throw new Error(`Vault no contiene el campo ${field} en path ${path}`);
      }
      return String(value);
    } catch (error) {
      this.logger.error(`Error obteniendo secreto de Vault: ${path}.${field}`);
      throw error;
    }
  }

  async getOptionalSecretField(
    path: string,
    field: string,
  ): Promise<string | undefined> {
    try {
      const data = await this.readSecretData(path);
      const value = data[field];
      return value ? String(value) : undefined;
    } catch (error) {
      this.logger.error(`Error obteniendo secreto de Vault: ${path}.${field}`);
      throw error;
    }
  }

  private async readSecretData(path: string): Promise<Record<string, unknown>> {
    const token = await this.getValidToken();

    this.vault = Vault({
      endpoint: this.endpoint,
      token: token,
    });

    this.logger.debug(`Leyendo secreto de Vault: ${path}`);
    const secret = await this.vault.read(path);

    if (!secret || !secret.data || !secret.data.data) {
      throw new Error(`Vault no contiene data en path ${path}`);
    }

    return secret.data.data as Record<string, unknown>;
  }

  getSecretKey(path: string): Promise<string> {
    return this.getSecretField(path, 'key');
  }

  async writeSecret(path: string, data: Record<string, string>): Promise<void> {
    try {
      const token = await this.getValidToken();
      this.vault = Vault({ endpoint: this.endpoint, token });
      this.logger.debug(`Escribiendo secreto en Vault: ${path}`);
      await this.vault.write(path, { data });
    } catch (error) {
      this.logger.error(`Error escribiendo secreto en Vault: ${path}`);
      throw error;
    }
  }
}
