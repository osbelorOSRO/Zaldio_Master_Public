import { describe, it, expect } from 'vitest';
import { safeCompare } from './safeCompare.js';

describe('safeCompare', () => {
  it('retorna true para strings iguales', () => {
    expect(safeCompare('secret-key', 'secret-key')).toBe(true);
  });

  it('retorna false para strings distintos', () => {
    expect(safeCompare('secret-key', 'wrong-key')).toBe(false);
  });

  it('retorna false para strings de distinta longitud', () => {
    expect(safeCompare('short', 'much-longer-value')).toBe(false);
  });

  it('retorna false cuando uno de los valores está vacío', () => {
    expect(safeCompare('', 'secret')).toBe(false);
    expect(safeCompare('secret', '')).toBe(false);
  });

  it('retorna true para strings vacíos iguales', () => {
    expect(safeCompare('', '')).toBe(true);
  });
});
