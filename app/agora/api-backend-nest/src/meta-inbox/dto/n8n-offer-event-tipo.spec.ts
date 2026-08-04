import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  N8nOfferEventCreateDto,
  OFFER_EVENT_TIPOS,
} from './n8n-offer-event-create.dto';
import { N8nOfferEventUpdateDto } from './n8n-offer-event-update.dto';
import { N8nOfferEventQueryDto } from './n8n-offer-event-query.dto';

function errorsFor<T extends object>(cls: new () => T, payload: object) {
  const dto = plainToInstance(cls, payload);
  return validate(dto as object, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
}

function validCreatePayload(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: 'sess-1',
    stageActual: 'intencion_ofertas',
    tipo: 'alta',
    codigo: 'PLAN_A',
    ...overrides,
  };
}

/**
 * OFFER_EVENT_TIPOS (TASK-048): agrega `portabilidad_prepago` y
 * `salto_prepago` a los 2 valores existentes (`alta`/`portabilidad`) —
 * habilita los 2 trámites nuevos de SIMPLIFICA a registrar/consultar sus
 * propios eventos de oferta (`thread_offer_events.tipo`), sin romper los
 * consumidores existentes (N8N, panel).
 */
describe('OFFER_EVENT_TIPOS (TASK-048)', () => {
  it('incluye los 4 tipos, con portabilidad_prepago y salto_prepago como los nuevos', () => {
    expect(OFFER_EVENT_TIPOS).toHaveLength(4);
    expect(OFFER_EVENT_TIPOS).toContain('alta');
    expect(OFFER_EVENT_TIPOS).toContain('portabilidad');
    expect(OFFER_EVENT_TIPOS).toContain('portabilidad_prepago');
    expect(OFFER_EVENT_TIPOS).toContain('salto_prepago');
  });

  describe('N8nOfferEventCreateDto.tipo', () => {
    it.each(OFFER_EVENT_TIPOS)('acepta tipo=%s', async (tipo) => {
      const errors = await errorsFor(
        N8nOfferEventCreateDto,
        validCreatePayload({ tipo }),
      );
      expect(errors).toHaveLength(0);
    });

    it('acepta idempotencyKey de acciones durables SIMPLIFICA', async () => {
      const errors = await errorsFor(
        N8nOfferEventCreateDto,
        validCreatePayload({ idempotencyKey: 'offer:decision-1:0' }),
      );
      expect(errors).toHaveLength(0);
    });

    it('rechaza un tipo arbitrario que no está en OFFER_EVENT_TIPOS', async () => {
      const errors = await errorsFor(
        N8nOfferEventCreateDto,
        validCreatePayload({ tipo: 'NO_EXISTE' }),
      );
      expect(errors.some((e) => e.property === 'tipo')).toBe(true);
    });
  });

  describe('N8nOfferEventUpdateDto.tipo', () => {
    it.each(OFFER_EVENT_TIPOS)('acepta tipo=%s', async (tipo) => {
      const errors = await errorsFor(N8nOfferEventUpdateDto, { tipo });
      expect(errors).toHaveLength(0);
    });

    it('acepta idempotencyKey de acciones durables SIMPLIFICA', async () => {
      const errors = await errorsFor(N8nOfferEventUpdateDto, {
        decision: 'acepta',
        idempotencyKey: 'offer-decision:decision-1:0',
      });
      expect(errors).toHaveLength(0);
    });

    it('rechaza un tipo arbitrario que no está en OFFER_EVENT_TIPOS', async () => {
      const errors = await errorsFor(N8nOfferEventUpdateDto, {
        tipo: 'NO_EXISTE',
      });
      expect(errors.some((e) => e.property === 'tipo')).toBe(true);
    });
  });

  describe('N8nOfferEventQueryDto.tipo', () => {
    it.each(OFFER_EVENT_TIPOS)('acepta tipo=%s', async (tipo) => {
      const errors = await errorsFor(N8nOfferEventQueryDto, { tipo });
      expect(errors).toHaveLength(0);
    });

    it('rechaza un tipo arbitrario que no está en OFFER_EVENT_TIPOS', async () => {
      const errors = await errorsFor(N8nOfferEventQueryDto, {
        tipo: 'NO_EXISTE',
      });
      expect(errors.some((e) => e.property === 'tipo')).toBe(true);
    });
  });
});
