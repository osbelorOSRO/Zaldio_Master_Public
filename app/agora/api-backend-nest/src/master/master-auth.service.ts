import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import jwt, { SignOptions } from 'jsonwebtoken';
import { MasterVaultService } from './master-vault.service';
import { MasterCacheService } from './master-cache.service';
import { MasterJtiDenylistService } from './master-jti-denylist.service';
import type { SignedTokenMetadata } from '../auth/token-metadata.interface';

const CACHE_TTL_JWT_KEY = 3600; // 1 hora — misma instancia entre redeployos normales

/**
 * Fork de AuthService para master: firma/verifica JWT con su propio
 * keypair RSA (MASTER_VAULT_JWT_*_PATH), su propio cache y su propio
 * denylist. A diferencia de tenant, NO inyecta tenant_id en el payload —
 * master no es un tenant.
 */
@Injectable()
export class MasterAuthService {
  private readonly logger = new Logger(MasterAuthService.name);

  constructor(
    private readonly vaultService: MasterVaultService,
    private readonly cache: MasterCacheService,
    private readonly config: ConfigService,
    private readonly jtiDenylist: MasterJtiDenylistService,
  ) {}

  private getRequiredVaultPath(envKey: string): string {
    const value = this.config.get<string>(envKey)?.trim();
    if (!value) {
      throw new Error(`${envKey} no está definido`);
    }
    return value;
  }

  private async getPrivateKey(): Promise<string> {
    const cached = await this.cache.get<string>('auth:jwt:privateKey');
    if (cached) return cached;
    const vaultPath = this.getRequiredVaultPath(
      'MASTER_VAULT_JWT_PRIVATE_KEY_PATH',
    );
    const key = await this.vaultService.getSecretKey(vaultPath);
    await this.cache.set('auth:jwt:privateKey', key, CACHE_TTL_JWT_KEY);
    return key;
  }

  async firmarToken(
    payload: object,
    expiresIn: string | number = '12h',
  ): Promise<string> {
    const signed = await this.firmarTokenConMetadata(payload, expiresIn);
    return signed.token;
  }

  async firmarTokenConMetadata(
    payload: object,
    expiresIn: string | number = '12h',
  ): Promise<SignedTokenMetadata> {
    const key = await this.getPrivateKey();
    const jti = randomUUID();
    const token = jwt.sign(payload, key, {
      algorithm: 'RS256',
      expiresIn,
      jwtid: jti,
    } as SignOptions);

    const decoded = jwt.decode(token);
    if (
      !decoded ||
      typeof decoded !== 'object' ||
      typeof decoded.exp !== 'number'
    ) {
      throw new Error('No se pudo determinar expiración del JWT firmado');
    }

    return {
      token,
      jti,
      expiresAt: new Date(decoded.exp * 1000),
    };
  }

  private async getPublicKey(): Promise<string> {
    const cached = await this.cache.get<string>('auth:jwt:publicKey');
    if (cached) return cached;
    const vaultPath = this.getRequiredVaultPath(
      'MASTER_VAULT_JWT_PUBLIC_KEY_PATH',
    );
    const key = await this.vaultService.getSecretKey(vaultPath);
    await this.cache.set('auth:jwt:publicKey', key, CACHE_TTL_JWT_KEY);
    return key;
  }

  async verificarToken(token: string): Promise<any> {
    try {
      const key = await this.getPublicKey();
      const payload = jwt.verify(token, key, { algorithms: ['RS256'] }) as {
        jti?: string;
      };

      if (payload.jti && (await this.jtiDenylist.isRevoked(payload.jti))) {
        throw new UnauthorizedException('Token revocado');
      }

      return payload;
    } catch (err: any) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      this.logger.warn(`Token inválido (master): ${err.message}`);
      throw new UnauthorizedException('Token inválido o expirado');
    }
  }
}
