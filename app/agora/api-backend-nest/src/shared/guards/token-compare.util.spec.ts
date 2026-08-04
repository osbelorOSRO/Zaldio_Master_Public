import { tokensMatch } from './token-compare.util';

describe('tokensMatch', () => {
  it('devuelve true para dos tokens idénticos', () => {
    expect(tokensMatch('abc123', 'abc123')).toBe(true);
  });

  it('devuelve false para tokens distintos de igual longitud', () => {
    expect(tokensMatch('abc123', 'abc124')).toBe(false);
  });

  it('devuelve false para tokens de distinta longitud', () => {
    expect(tokensMatch('abc', 'abc123')).toBe(false);
  });

  it('devuelve false si alguno es vacío/undefined/null', () => {
    expect(tokensMatch('', 'abc')).toBe(false);
    expect(tokensMatch('abc', '')).toBe(false);
    expect(tokensMatch(undefined, 'abc')).toBe(false);
    expect(tokensMatch('abc', null)).toBe(false);
  });
});
