import { computeRange } from './range';

describe('computeRange', () => {
  it.each([
    { totalPoints: 0, expectedRange: 1 },
    { totalPoints: 19.75, expectedRange: 1 },
    { totalPoints: 20, expectedRange: 2 },
    { totalPoints: 35, expectedRange: 2 },
    { totalPoints: 35.25, expectedRange: 3 },
  ])(
    'retorna rango $expectedRange para $totalPoints puntos',
    ({ totalPoints, expectedRange }) => {
      expect(computeRange(totalPoints)).toBe(expectedRange);
    },
  );
});
