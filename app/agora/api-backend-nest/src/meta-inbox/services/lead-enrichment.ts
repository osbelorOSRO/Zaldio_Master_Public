export function inferAgeRangeFromRut(rut: string | null | undefined): string {
  if (!rut) return 'NO_DEFINIDO';
  const numeric = parseInt(rut.split('-')[0].replace(/\./g, ''), 10);
  if (isNaN(numeric)) return 'NO_DEFINIDO';
  if (numeric < 9_000_000) return 'RANGO_65_PLUS';
  if (numeric < 12_000_000) return 'RANGO_55_64';
  if (numeric < 14_000_000) return 'RANGO_45_54';
  if (numeric < 17_000_000) return 'RANGO_35_44';
  if (numeric < 19_000_000) return 'RANGO_25_34';
  if (numeric < 21_000_000) return 'RANGO_18_24';
  return 'NO_DEFINIDO';
}
