import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import {
  normalizeAndValidateCantidadLineas,
  normalizeAndValidateLineas,
  normalizeAndValidateOfertaSeleccionada,
  normalizeAndValidateRut,
  normalizeAndValidateTramite,
} from './slot-normalization.util';

describe('normalizeAndValidateRut', () => {
  it('acepta un RUT válido con puntos y guion', () => {
    const result = normalizeAndValidateRut('12.345.678-5');
    expect(result).toEqual({
      formatted: '12345678-5',
      body: '12345678',
      dv: '5',
    });
  });

  it('acepta un RUT válido sin formato', () => {
    expect(normalizeAndValidateRut('123456785').formatted).toBe('12345678-5');
  });

  it('acepta dígito verificador K (case-insensitive)', () => {
    const result = normalizeAndValidateRut('10000013-k');
    expect(result).toEqual({
      formatted: '10000013-K',
      body: '10000013',
      dv: 'K',
    });
  });

  it('rechaza dígito verificador incorrecto', () => {
    expect(() => normalizeAndValidateRut('12345678-9')).toThrow(
      SimplificaDomainException,
    );
  });

  it('rechaza formato inválido (muy corto)', () => {
    expect(() => normalizeAndValidateRut('12-3')).toThrow(
      SimplificaDomainException,
    );
  });

  it('el error tiene code VALIDATION_ERROR', () => {
    expect.assertions(1);
    try {
      normalizeAndValidateRut('12345678-9');
    } catch (e) {
      expect((e as SimplificaDomainException).code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('normalizeAndValidateLineas', () => {
  it('normaliza un único número de 9 dígitos', () => {
    expect(normalizeAndValidateLineas('912345678').formatted).toEqual([
      '912345678',
    ]);
  });

  it('agrega el 9 inicial cuando faltan 8 dígitos', () => {
    expect(normalizeAndValidateLineas('12345678').formatted).toEqual([
      '912345678',
    ]);
  });

  it('acepta prefijo +56', () => {
    expect(normalizeAndValidateLineas('+56 9 1234 5678').formatted).toEqual([
      '912345678',
    ]);
  });

  it('soporta múltiples líneas separadas por coma y deduplica', () => {
    expect(
      normalizeAndValidateLineas('912345678, 912345678, 987654321').formatted,
    ).toEqual(['912345678', '987654321']);
  });

  it('rechaza valor vacío', () => {
    expect(() => normalizeAndValidateLineas('')).toThrow(
      SimplificaDomainException,
    );
  });

  it('rechaza un número con longitud inválida', () => {
    expect(() => normalizeAndValidateLineas('123')).toThrow(
      SimplificaDomainException,
    );
  });
});

describe('normalizeAndValidateCantidadLineas', () => {
  it('acepta enteros positivos razonables', () => {
    expect(normalizeAndValidateCantidadLineas('3')).toBe(3);
  });

  it('acepta cantidades escritas en palabras por el intérprete', () => {
    expect(normalizeAndValidateCantidadLineas('uno')).toBe(1);
    expect(normalizeAndValidateCantidadLineas('una')).toBe(1);
    expect(normalizeAndValidateCantidadLineas('dos')).toBe(2);
  });

  it('rechaza cero, negativos y no numéricos', () => {
    expect(() => normalizeAndValidateCantidadLineas('0')).toThrow(
      SimplificaDomainException,
    );
    expect(() => normalizeAndValidateCantidadLineas('-1')).toThrow(
      SimplificaDomainException,
    );
    expect(() => normalizeAndValidateCantidadLineas('varias')).toThrow(
      SimplificaDomainException,
    );
  });

  it('rechaza cantidades no razonables (>20)', () => {
    expect(() => normalizeAndValidateCantidadLineas('999')).toThrow(
      SimplificaDomainException,
    );
  });
});

describe('normalizeAndValidateTramite', () => {
  it('normaliza a snake_case en minúsculas sin acentos', () => {
    expect(normalizeAndValidateTramite('Portabilidad Postpago')).toBe(
      'portabilidad_postpago',
    );
  });

  it('rechaza caracteres fuera de [a-z0-9_] (p.ej. signos de puntuación)', () => {
    expect(() => normalizeAndValidateTramite('línea nueva!!')).toThrow(
      SimplificaDomainException,
    );
  });

  it('rechaza cadena vacía', () => {
    expect(() => normalizeAndValidateTramite('   ')).toThrow(
      SimplificaDomainException,
    );
  });
});

describe('normalizeAndValidateOfertaSeleccionada', () => {
  it('normaliza a mayúsculas y recorta espacios', () => {
    expect(normalizeAndValidateOfertaSeleccionada(' e2e1 ')).toBe('E2E1');
  });

  it('rechaza cadena vacía', () => {
    expect(() => normalizeAndValidateOfertaSeleccionada('')).toThrow(
      SimplificaDomainException,
    );
  });

  it('rechaza caracteres no permitidos', () => {
    expect(() => normalizeAndValidateOfertaSeleccionada('E2E1 PLUS!')).toThrow(
      SimplificaDomainException,
    );
  });
});
