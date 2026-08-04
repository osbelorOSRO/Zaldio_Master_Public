import { integration_type } from '@prisma/client';

export function resolveIntegrationType(
  provider: string,
  objectType: string,
): integration_type {
  const p = (provider || '').toUpperCase();
  const o = (objectType || '').toUpperCase();
  if (p === 'BAILEYS') return 'WHATSAPP';
  if (p === 'FCA') return 'FCA';
  if (p === 'META' && o === 'INSTAGRAM') return 'META_INSTAGRAM';
  return 'META_PAGE';
}
