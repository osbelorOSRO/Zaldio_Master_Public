import { timingSafeEqual } from 'crypto';

/**
 * Comparación en tiempo constante de dos tokens (TASK-060, defensa contra
 * timing attacks). Un `!==` normal corta en el primer byte distinto y filtra,
 * por el tiempo de respuesta, cuántos caracteres del secreto se acertaron.
 *
 * Devuelve false si alguno es vacío/undefined o de distinta longitud. La
 * comparación byte-a-byte de dos buffers de igual longitud sí es de tiempo
 * constante (timingSafeEqual); el corto-circuito por longitud es estándar y
 * aceptable — solo revela la longitud del secreto, no su contenido.
 */
export function tokensMatch(
  provided: string | undefined | null,
  expected: string | undefined | null,
): boolean {
  if (!provided || !expected) {
    return false;
  }
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}
