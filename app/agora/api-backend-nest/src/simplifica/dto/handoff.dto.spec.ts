import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { HANDOFF_REASONS, SimplificaHandoffRequestDto } from './handoff.dto';

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: 'sess-1',
    reason: 'EXPLICIT_REQUEST',
    idempotencyKey: 'key-1',
    payload: {
      summary: 'Trámite línea nueva; crédito insuficiente para la cantidad.',
      currentNode: 'evaluacion_credito',
    },
    ...overrides,
  };
}

async function errorsFor(payload: object) {
  const dto = plainToInstance(SimplificaHandoffRequestDto, payload);
  return validate(dto, { whitelist: true, forbidNonWhitelisted: true });
}

describe('SimplificaHandoffRequestDto (TASK-045)', () => {
  it('HANDOFF_REASONS incluye los 7 motivos, con INELIGIBLE_QUANTITY como el nuevo', () => {
    expect(HANDOFF_REASONS).toHaveLength(7);
    expect(HANDOFF_REASONS).toContain('INELIGIBLE_QUANTITY');
  });

  it.each(HANDOFF_REASONS)('acepta reason=%s', async (reason) => {
    const errors = await errorsFor(validPayload({ reason }));
    expect(errors).toHaveLength(0);
  });

  it('acepta reason=INELIGIBLE_QUANTITY (línea nueva, crédito no cubre la cantidad solicitada)', async () => {
    const errors = await errorsFor(
      validPayload({ reason: 'INELIGIBLE_QUANTITY' }),
    );
    expect(errors).toHaveLength(0);
  });

  it('rechaza un reason arbitrario que no está en HANDOFF_REASONS', async () => {
    const errors = await errorsFor(validPayload({ reason: 'NO_EXISTE' }));
    expect(errors.some((e) => e.property === 'reason')).toBe(true);
  });
});
