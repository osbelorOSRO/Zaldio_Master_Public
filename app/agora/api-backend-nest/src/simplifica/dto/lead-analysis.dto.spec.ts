import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SimplificaLeadAnalysisPatchDto } from './lead-analysis.dto';
import { N8nLeadAnalysisPatchDto } from '../../meta-inbox/dto/n8n-lead-analysis-patch.dto';

async function errorsFor<T extends object>(cls: new () => T, payload: object) {
  const dto = plainToInstance(cls, payload);
  return validate(dto, { whitelist: true, forbidNonWhitelisted: true });
}

describe('SimplificaLeadAnalysisPatchDto (TASK-030)', () => {
  it.each(['GANADO', 'PERDIDO'])('acepta result=%s', async (result) => {
    const errors = await errorsFor(SimplificaLeadAnalysisPatchDto, { result });
    expect(errors).toHaveLength(0);
  });

  it('rechaza result=EN_PROCESO (SIMPLIFICA solo cierra a un valor terminal)', async () => {
    const errors = await errorsFor(SimplificaLeadAnalysisPatchDto, {
      result: 'EN_PROCESO',
    });
    expect(errors.some((e) => e.property === 'result')).toBe(true);
  });

  it('rechaza un result arbitrario', async () => {
    const errors = await errorsFor(SimplificaLeadAnalysisPatchDto, {
      result: 'CUALQUIERA',
    });
    expect(errors.some((e) => e.property === 'result')).toBe(true);
  });

  it('acepta un patch parcial sin result', async () => {
    const errors = await errorsFor(SimplificaLeadAnalysisPatchDto, {
      leadType: 'LEAD',
      customerType: 'nuevo',
    });
    expect(errors).toHaveLength(0);
  });

  // Regresión: la ruta N8N NO expone `result` — con forbidNonWhitelisted el
  // envío de `result` es rechazado antes de llegar al servicio. La garantía N8N
  // (no puede fijar result/campos de cierre) se preserva intacta.
  it('regresión: N8nLeadAnalysisPatchDto rechaza `result` (campo no permitido)', async () => {
    const errors = await errorsFor(N8nLeadAnalysisPatchDto, {
      result: 'GANADO',
    });
    expect(errors.some((e) => e.property === 'result')).toBe(true);
    expect('result' in new N8nLeadAnalysisPatchDto()).toBe(false);
  });
});
