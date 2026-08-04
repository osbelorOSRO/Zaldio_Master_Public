import { deriveBusinessOutcome } from './evaluation-outcome.util';
import { PrecheckDecisionResult } from '../precheck/precheck.types';

const rutScoring = {
  creditLimit: 1000,
  riskScore: 10,
  internalDebt: 0,
  checks: { creditLimitOk: true, riskScoreOk: true, internalDebtOk: true },
  isEligible: true,
};

describe('deriveBusinessOutcome', () => {
  it('salto_rut: isEligible=true -> eligible', () => {
    const result: PrecheckDecisionResult = {
      mode: 'salto_rut',
      jobId: 'job-1',
      subscriber: null,
      decision: rutScoring,
    };

    expect(deriveBusinessOutcome(result)).toBe('eligible');
  });

  it('salto_rut: isEligible=false -> not_eligible', () => {
    const result: PrecheckDecisionResult = {
      mode: 'salto_rut',
      jobId: 'job-1',
      subscriber: null,
      decision: { ...rutScoring, isEligible: false },
    };

    expect(deriveBusinessOutcome(result)).toBe('not_eligible');
  });

  it('salto_rut_linea: elegible solo si Check 1 y Check 2 pasan ambos', () => {
    const result: PrecheckDecisionResult = {
      mode: 'salto_rut_linea',
      jobId: 'job-1',
      subscriber: null,
      decision: {
        rutCheck: rutScoring,
        lineCheck: {
          code: 'OK',
          carrier: 'Movistar',
          description: 'ok',
          lineFeasibility: 'feasible',
          isConfirmedMovistarPrepago: true,
        },
      },
    };

    expect(deriveBusinessOutcome(result)).toBe('eligible');
  });

  it('salto_rut_linea: Check 1 pasa pero Check 2 no -> not_eligible', () => {
    const result: PrecheckDecisionResult = {
      mode: 'salto_rut_linea',
      jobId: 'job-1',
      subscriber: null,
      decision: {
        rutCheck: rutScoring,
        lineCheck: {
          code: 'OK',
          carrier: 'Otro',
          description: 'no confirmado',
          lineFeasibility: 'feasible',
          isConfirmedMovistarPrepago: false,
        },
      },
    };

    expect(deriveBusinessOutcome(result)).toBe('not_eligible');
  });

  it('salto_rut_linea: Check 1 no pasa aunque Check 2 sí -> not_eligible', () => {
    const result: PrecheckDecisionResult = {
      mode: 'salto_rut_linea',
      jobId: 'job-1',
      subscriber: null,
      decision: {
        rutCheck: { ...rutScoring, isEligible: false },
        lineCheck: {
          code: 'OK',
          carrier: 'Movistar',
          description: 'ok',
          lineFeasibility: 'feasible',
          isConfirmedMovistarPrepago: true,
        },
      },
    };

    expect(deriveBusinessOutcome(result)).toBe('not_eligible');
  });

  it('habilitacion: usa isEligible del shape crudo si está presente', () => {
    const result: PrecheckDecisionResult = {
      mode: 'habilitacion',
      jobId: 'job-1',
      subscriber: null,
      decision: { isEligible: true, otherField: 'x' },
    };

    expect(deriveBusinessOutcome(result)).toBe('eligible');
  });

  it('habilitacion: acepta is_eligible snake_case', () => {
    const result: PrecheckDecisionResult = {
      mode: 'habilitacion',
      jobId: 'job-1',
      subscriber: null,
      decision: { is_eligible: false },
    };

    expect(deriveBusinessOutcome(result)).toBe('not_eligible');
  });

  it('habilitacion: sin campo isEligible-like -> null, nunca fabrica un resultado', () => {
    const result: PrecheckDecisionResult = {
      mode: 'habilitacion',
      jobId: 'job-1',
      subscriber: null,
      decision: { someUnrelatedField: 42 },
    };

    expect(deriveBusinessOutcome(result)).toBeNull();
  });

  it('portabilidad: mismo comportamiento conservador que habilitacion', () => {
    const result: PrecheckDecisionResult = {
      mode: 'portabilidad',
      jobId: 'job-1',
      subscriber: null,
      decision: {},
    };

    expect(deriveBusinessOutcome(result)).toBeNull();
  });
});
