import {
  countWeekdaysUtc,
  formatDateOnlyUtc,
  monthUtcRange,
  parseDateOnlyToUtcDate,
} from './date-only';

describe('date-only helpers', () => {
  it('parsea YYYY-MM-DD como medianoche UTC del mismo dia calendario', () => {
    const date = parseDateOnlyToUtcDate('2026-07-06');

    expect(date.toISOString()).toBe('2026-07-06T00:00:00.000Z');
    expect(formatDateOnlyUtc(date)).toBe('2026-07-06');
  });

  it('rechaza fechas imposibles', () => {
    expect(() => parseDateOnlyToUtcDate('2026-02-31')).toThrow(RangeError);
    expect(() => parseDateOnlyToUtcDate('06-07-2026')).toThrow(RangeError);
  });

  it('crea rangos mensuales UTC semiabiertos', () => {
    expect(monthUtcRange(2026, 7)).toEqual({
      start: new Date('2026-07-01T00:00:00.000Z'),
      end: new Date('2026-08-01T00:00:00.000Z'),
    });
    expect(monthUtcRange(2026, 12)).toEqual({
      start: new Date('2026-12-01T00:00:00.000Z'),
      end: new Date('2027-01-01T00:00:00.000Z'),
    });
  });

  it('cuenta dias habiles con UTC y excluye feriados por date-key', () => {
    const holidays = new Set(['2026-07-07']);

    expect(
      countWeekdaysUtc(
        parseDateOnlyToUtcDate('2026-07-06'),
        parseDateOnlyToUtcDate('2026-07-12'),
        holidays,
      ),
    ).toBe(4);
  });
});
