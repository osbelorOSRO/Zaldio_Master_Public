import axios from 'axios';
import { PrecheckClientService } from './precheck-client.gateway';
import { PrecheckTechnicalError } from './precheck.errors';
import { PrecheckValidateRequest } from './precheck.types';

jest.mock('axios');

const mockedRequest = axios.request as jest.Mock;
const mockedIsAxiosError = axios.isAxiosError as unknown as jest.Mock;

function makeAxiosTimeoutError(): unknown {
  const err = Object.assign(new Error('timeout of 45000ms exceeded'), {
    code: 'ECONNABORTED',
  });
  return err;
}

function makeAxiosNetworkError(): unknown {
  return Object.assign(new Error('connect ECONNREFUSED'), {
    code: 'ECONNREFUSED',
  });
}

const baseReq: PrecheckValidateRequest = {
  mode: 'habilitacion',
  validationType: 'monoLine',
  sessionId: 'session-1',
  rut: '11111111-1',
};

describe('PrecheckClientService', () => {
  let config: { get: jest.Mock };
  let service: PrecheckClientService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useRealTimers();
    config = { get: jest.fn().mockReturnValue('http://precheck.local') };
    mockedIsAxiosError.mockImplementation(
      (err: unknown) =>
        !!err &&
        typeof err === 'object' &&
        'code' in (err as Record<string, unknown>),
    );
    service = new PrecheckClientService(config as never);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('validate()', () => {
    it('AC1: returns { jobId } on success and posts to /validate', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 201,
        data: { jobId: 'job-abc' },
      });

      const result = await service.validate(baseReq);

      expect(result).toEqual({ jobId: 'job-abc' });
      expect(mockedRequest).toHaveBeenCalledTimes(1);
      expect(mockedRequest.mock.calls[0][0]).toMatchObject({
        url: 'http://precheck.local/validate',
        method: 'post',
        data: baseReq,
      });
    });

    it('normalizes job_id to jobId when the response uses snake_case', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { job_id: 'job-snake' },
      });

      const result = await service.validate(baseReq);

      expect(result).toEqual({ jobId: 'job-snake' });
    });

    it('AC2: a timeout raises PrecheckTechnicalError(TIMEOUT), never a commercial result', async () => {
      mockedRequest.mockRejectedValue(makeAxiosTimeoutError());

      const promise = service.validate(baseReq);

      await expect(promise).rejects.toBeInstanceOf(PrecheckTechnicalError);
      await expect(promise).rejects.toMatchObject({ code: 'TIMEOUT' });
      // Reintenta hasta el tope acotado (1 intento inicial + 2 reintentos).
      expect(mockedRequest).toHaveBeenCalledTimes(3);
    });

    it('retries on HTTP 5xx up to the bound, then throws HTTP_5XX', async () => {
      mockedRequest.mockResolvedValue({ status: 503, data: {} });

      const promise = service.validate(baseReq);

      await expect(promise).rejects.toMatchObject({
        code: 'HTTP_5XX',
        httpStatus: 503,
      });
      expect(mockedRequest).toHaveBeenCalledTimes(3);
    });

    it('never retries on a 4xx response', async () => {
      mockedRequest.mockResolvedValue({ status: 422, data: { error: 'bad' } });

      await expect(service.validate(baseReq)).rejects.toMatchObject({
        code: 'BAD_RESPONSE',
        httpStatus: 422,
      });
      expect(mockedRequest).toHaveBeenCalledTimes(1);
    });

    it('a network error (non-timeout) raises PrecheckTechnicalError(NETWORK)', async () => {
      mockedRequest.mockRejectedValue(makeAxiosNetworkError());

      await expect(service.validate(baseReq)).rejects.toMatchObject({
        code: 'NETWORK',
      });
      expect(mockedRequest).toHaveBeenCalledTimes(3);
    });

    it('a malformed success response raises BAD_RESPONSE, not a commercial result', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { foo: 'bar' },
      });

      await expect(service.validate(baseReq)).rejects.toMatchObject({
        code: 'BAD_RESPONSE',
      });
    });

    it('raises a technical CONFIG error when PRECHECK_URL is unset', async () => {
      config.get.mockReturnValue(undefined);

      await expect(service.validate(baseReq)).rejects.toMatchObject({
        code: 'CONFIG',
      });
      expect(mockedRequest).not.toHaveBeenCalled();
    });

    it('never sends an Authorization header — precheck-service does not validate any auth', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { jobId: 'job-no-auth' },
      });

      await service.validate(baseReq);

      expect(
        mockedRequest.mock.calls[0][0].headers.Authorization,
      ).toBeUndefined();
    });
  });

  describe('circuit breaker wiring', () => {
    it('opens after threshold consecutive failures, fails fast without network, then recovers via half-open on success', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      // Reconstruir el servicio con los fake timers ya activos: el circuit
      // breaker interno captura `Date.now` en su constructor.
      service = new PrecheckClientService(config as never);

      // 4xx no reintenta: cada llamada cuenta como UNA falla consecutiva
      // para el circuito, sin timers de backoff involucrados.
      mockedRequest.mockResolvedValue({ status: 400, data: {} });

      for (let i = 0; i < 5; i++) {
        await expect(service.validate(baseReq)).rejects.toMatchObject({
          code: 'BAD_RESPONSE',
        });
      }
      expect(mockedRequest).toHaveBeenCalledTimes(5);

      mockedRequest.mockClear();
      await expect(service.validate(baseReq)).rejects.toMatchObject({
        code: 'CIRCUIT_OPEN',
      });
      expect(mockedRequest).not.toHaveBeenCalled();

      // Tras el cooldown, entra en half-open y una prueba exitosa cierra el circuito.
      jest.setSystemTime(new Date('2026-01-01T00:00:30.001Z'));
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { jobId: 'job-recovered' },
      });

      await expect(service.validate(baseReq)).resolves.toEqual({
        jobId: 'job-recovered',
      });
    });
  });

  describe('getStatus()', () => {
    it('parses status and normalizes queue_position to queuePosition', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { status: 'queued', queue_position: 3 },
      });

      const result = await service.getStatus('job-1');

      expect(result).toEqual({ status: 'queued', queuePosition: 3 });
      expect(mockedRequest.mock.calls[0][0]).toMatchObject({
        url: 'http://precheck.local/status/job-1',
        method: 'get',
      });
    });

    it('omits queuePosition when absent', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { status: 'completed' },
      });

      const result = await service.getStatus('job-1');

      expect(result).toEqual({ status: 'completed' });
    });

    it('raises BAD_RESPONSE for an unknown status value', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { status: 'not_a_real_status' },
      });

      await expect(service.getStatus('job-1')).rejects.toMatchObject({
        code: 'BAD_RESPONSE',
      });
    });
  });

  describe('getDecision()', () => {
    it('returns a raw commercial decision for mode=habilitacion', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { jobId: 'job-1', decision: { anything: 'goes' } },
      });

      const result = await service.getDecision('job-1', 'habilitacion');

      expect(result).toEqual({
        mode: 'habilitacion',
        jobId: 'job-1',
        decision: { anything: 'goes' },
        subscriber: null,
      });
    });

    it('parses the typed rutCheck decision for mode=salto_rut — checks/isEligible are siblings of decision, not nested (real precheck-service shape)', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: {
          jobId: 'job-2',
          creditLimit: 100,
          riskScore: 50,
          internalDebt: 0,
          checks: {
            creditLimitOk: true,
            riskScoreOk: true,
            internalDebtOk: true,
          },
          isEligible: true,
          decision: {
            route: 'salto_rut_eligible',
            isEligible: true,
            failedChecks: [],
            reasonCode: null,
            clientMessage: null,
          },
        },
      });

      const result = await service.getDecision('job-2', 'salto_rut');

      expect(result).toEqual({
        mode: 'salto_rut',
        jobId: 'job-2',
        decision: {
          creditLimit: 100,
          riskScore: 50,
          internalDebt: 0,
          checks: {
            creditLimitOk: true,
            riskScoreOk: true,
            internalDebtOk: true,
          },
          isEligible: true,
          reasonCode: null,
          clientMessage: null,
        },
        subscriber: null,
      });
    });

    it('parses the typed rutCheck + lineCheck decision for mode=salto_rut_linea — rutCheck/lineCheck are siblings of decision, not nested (real precheck-service shape)', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: {
          jobId: 'job-3',
          rutCheck: {
            creditLimit: null,
            riskScore: null,
            internalDebt: null,
            checks: {
              creditLimitOk: false,
              riskScoreOk: true,
              internalDebtOk: true,
            },
            isEligible: false,
          },
          lineCheck: {
            code: 'OK',
            carrier: 'MOVISTAR',
            description: 'linea confirmada',
            lineFeasibility: 'feasible',
            isConfirmedMovistarPrepago: true,
          },
          decision: {
            route: 'rut_not_eligible',
            rutEligible: false,
            lineConfirmed: true,
            isEligible: false,
            reasonCode: 'INSUFFICIENT_CREDIT',
            clientMessage:
              'Lamentablemente tu RUT no cumple con el límite de crédito necesario para continuar con la solicitud de plan para salto prepago Movistar.',
          },
        },
      });

      const result = await service.getDecision('job-3', 'salto_rut_linea');

      expect(result).toEqual({
        mode: 'salto_rut_linea',
        jobId: 'job-3',
        decision: {
          rutCheck: {
            creditLimit: null,
            riskScore: null,
            internalDebt: null,
            checks: {
              creditLimitOk: false,
              riskScoreOk: true,
              internalDebtOk: true,
            },
            isEligible: false,
          },
          lineCheck: {
            code: 'OK',
            carrier: 'MOVISTAR',
            description: 'linea confirmada',
            lineFeasibility: 'feasible',
            isConfirmedMovistarPrepago: true,
          },
          reasonCode: 'INSUFFICIENT_CREDIT',
          clientMessage:
            'Lamentablemente tu RUT no cumple con el límite de crédito necesario para continuar con la solicitud de plan para salto prepago Movistar.',
        },
        subscriber: null,
      });
    });

    // Frente 2 de "salida de N8N, datos de contacto y análisis de lead"
    // (2026-08-01): subscriber es hermano de decision en el JSON crudo,
    // shape exacto de precheck-service's extract_retrieve_subscriber.
    it('parsea subscriber cuando trae identidad real, tolera campos ausentes con null', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: {
          jobId: 'job-5',
          decision: { isEligible: true },
          subscriber: {
            hasData: true,
            dataStatus: 'data_available',
            hasName: true,
            hasLastName: true,
            hasFullName: true,
            hasUsableIdentity: true,
            name: 'Juan',
            lastName: 'Pérez',
            fullName: 'Juan Pérez',
            documentNumber: '12345678-9',
            customerRut: '12345678-9',
            email: 'juan@example.com',
            address: 'Av. Siempre Viva 123',
            commune: 'Providencia',
            region: 'Metropolitana',
            // campos que precheck-service también manda pero que este
            // cliente no transporta (cost/satisfaction/etc) — deben
            // ignorarse sin romper el parseo.
            cost: 1000,
            subscriptionsCount: 1,
          },
        },
      });

      const result = await service.getDecision('job-5', 'habilitacion');

      expect(result).toEqual({
        mode: 'habilitacion',
        jobId: 'job-5',
        decision: { isEligible: true },
        subscriber: {
          hasData: true,
          dataStatus: 'data_available',
          hasName: true,
          hasLastName: true,
          hasFullName: true,
          hasUsableIdentity: true,
          name: 'Juan',
          lastName: 'Pérez',
          fullName: 'Juan Pérez',
          documentNumber: '12345678-9',
          customerRut: '12345678-9',
          email: 'juan@example.com',
          address: 'Av. Siempre Viva 123',
          commune: 'Providencia',
          region: 'Metropolitana',
        },
      });
    });

    it('subscriber ausente o sin datos usables (RUT no encontrado en APIX) se resuelve a null, nunca se inventa', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: {
          jobId: 'job-6',
          decision: { isEligible: false },
          subscriber: {
            hasData: false,
            dataStatus: 'data_not_found',
            hasName: false,
            hasLastName: false,
            hasFullName: false,
            hasUsableIdentity: false,
            name: null,
            lastName: null,
            fullName: null,
            documentNumber: null,
            customerRut: null,
            email: null,
            address: null,
            commune: null,
            region: null,
          },
        },
      });

      const result = await service.getDecision('job-6', 'habilitacion');

      expect(result.subscriber?.hasUsableIdentity).toBe(false);
      expect(result.subscriber?.customerRut).toBeNull();
    });

    it('raises BAD_RESPONSE when the decision envelope is missing `decision`', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { jobId: 'job-4' },
      });

      await expect(
        service.getDecision('job-4', 'habilitacion'),
      ).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    });

    it('raises BAD_RESPONSE for a malformed salto_rut decision (missing checks)', async () => {
      mockedRequest.mockResolvedValueOnce({
        status: 200,
        data: { jobId: 'job-5', decision: { isEligible: true } },
      });

      await expect(
        service.getDecision('job-5', 'salto_rut'),
      ).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    });
  });
});
