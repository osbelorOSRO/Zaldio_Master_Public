import jwt from 'jsonwebtoken';
import { VaultService } from './vaultService.js';
import { logger } from './logger.js';
import { isRevokedJti } from './jtiDenylist.js';

// tenant y master firman con llaves RSA distintas (separación completa,
// ver docs-internal/activos, plan de separación master/tenant 2026-07-04).
// El websocket es infraestructura compartida: verifica tokens de ambos,
// probando primero la llave de tenant y, si la firma no valida, la de master.
const vaultServiceTenant = new VaultService();
const vaultServiceMaster = new VaultService({
  roleIdEnv: 'MASTER_VAULT_ROLE_ID',
  secretIdEnv: 'MASTER_VAULT_SECRET_ID',
});

let cachedKeyTenant = '';
let cachedKeyMaster = '';

const getRequiredVaultPath = (envKey: string): string => {
  const value = process.env[envKey]?.trim();
  if (!value) {
    throw new Error(`${envKey} no esta definido`);
  }
  return value;
};

function verifyWithKey(token: string, key: string): Promise<any> {
  return new Promise((resolve, reject) => {
    jwt.verify(token, key, { algorithms: ['RS256'] }, (err, decoded) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(decoded);
    });
  });
}

export const verifyTokenHuman = async (token: string): Promise<any> => {
  if (!cachedKeyTenant) {
    const path = getRequiredVaultPath('VAULT_JWT_PUBLIC_KEY_PATH');
    cachedKeyTenant = await vaultServiceTenant.getSecretKey(path, 'key');
  }

  let decoded: any;
  try {
    decoded = await verifyWithKey(token, cachedKeyTenant);
  } catch (tenantErr) {
    try {
      if (!cachedKeyMaster) {
        const masterPath = getRequiredVaultPath('MASTER_VAULT_JWT_PUBLIC_KEY_PATH');
        cachedKeyMaster = await vaultServiceMaster.getSecretKey(masterPath, 'key');
      }
      decoded = await verifyWithKey(token, cachedKeyMaster);
    } catch (masterErr) {
      logger.error('Error en jwt.verify (human): firma no coincide con llave de tenant ni de master', {
        tenantError: (tenantErr as Error).message,
        masterError: (masterErr as Error).message,
      });
      throw tenantErr;
    }
  }

  if (await isRevokedJti((decoded as { jti?: string } | null)?.jti)) {
    logger.warn('JWT revocado rechazado en websocket');
    throw new Error('Token revocado');
  }

  return decoded;
};
