import {
  computeEvaluationFingerprint,
  computeSlotValueFingerprint,
} from './evaluation-fingerprint.util';

describe('computeEvaluationFingerprint', () => {
  it('es determinista para el mismo input', () => {
    const a = computeEvaluationFingerprint({
      sessionId: 'sess-1',
      flowId: 'portabilidad_postpago',
      rut: '12345678-9',
      lines: ['912345678'],
    });
    const b = computeEvaluationFingerprint({
      sessionId: 'sess-1',
      flowId: 'portabilidad_postpago',
      rut: '12345678-9',
      lines: ['912345678'],
    });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('el orden de las líneas no cambia el fingerprint (sorted(lines))', () => {
    const a = computeEvaluationFingerprint({
      sessionId: 'sess-1',
      flowId: 'linea_nueva',
      rut: '12345678-9',
      lines: ['911111111', '922222222'],
    });
    const b = computeEvaluationFingerprint({
      sessionId: 'sess-1',
      flowId: 'linea_nueva',
      rut: '12345678-9',
      lines: ['922222222', '911111111'],
    });
    expect(a).toBe(b);
  });

  it('cambiar el RUT cambia el fingerprint', () => {
    const a = computeEvaluationFingerprint({
      sessionId: 'sess-1',
      flowId: 'linea_nueva',
      rut: '12345678-9',
      lines: [],
    });
    const b = computeEvaluationFingerprint({
      sessionId: 'sess-1',
      flowId: 'linea_nueva',
      rut: '11111111-1',
      lines: [],
    });
    expect(a).not.toBe(b);
  });

  it('cambiar el flowId cambia el fingerprint (aunque el resto sea igual)', () => {
    const a = computeEvaluationFingerprint({
      sessionId: 'sess-1',
      flowId: 'portabilidad_postpago',
      rut: '12345678-9',
      lines: [],
    });
    const b = computeEvaluationFingerprint({
      sessionId: 'sess-1',
      flowId: 'portabilidad_prepago',
      rut: '12345678-9',
      lines: [],
    });
    expect(a).not.toBe(b);
  });
});

describe('computeSlotValueFingerprint', () => {
  it('mismo valor normalizado -> mismo fingerprint', () => {
    expect(computeSlotValueFingerprint('12345678-9')).toBe(
      computeSlotValueFingerprint('12345678-9'),
    );
  });

  it('valor distinto -> fingerprint distinto', () => {
    expect(computeSlotValueFingerprint('12345678-9')).not.toBe(
      computeSlotValueFingerprint('11111111-1'),
    );
  });

  it('es sensible al orden dentro de arrays (ya se ordena antes de llamar si corresponde)', () => {
    expect(computeSlotValueFingerprint(['a', 'b'])).not.toBe(
      computeSlotValueFingerprint(['b', 'a']),
    );
  });
});
