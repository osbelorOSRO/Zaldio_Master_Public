import crypto from 'crypto';
import bcrypt from 'bcryptjs';

export async function generarTokenUnico(): Promise<{
  plain: string;
  hash: string;
}> {
  const plain = crypto.randomBytes(4).toString('hex').toUpperCase();
  const hash = await bcrypt.hash(plain, 10);
  return { plain, hash };
}

export function expiracionEn(horas = 24): Date {
  const d = new Date();
  d.setHours(d.getHours() + horas);
  return d;
}
