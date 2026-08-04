import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { CircuitBreaker, CircuitOpenError } from './circuit-breaker';
import { PrecheckTechnicalError } from './precheck.errors';
import {
  PrecheckCommercialDecision,
  PrecheckDecisionResult,
  PrecheckJobStatus,
  PrecheckMode,
  PrecheckRutScoringDecision,
  PrecheckSaltoRutLineaDecision,
  PrecheckStatusResult,
  PrecheckSubscriberInfo,
  PrecheckValidateRequest,
  PrecheckValidateResult,
} from './precheck.types';

/** Sección 12.6.4: timeout comercial del propio precheck-service. */
const DEFAULT_VALIDATE_TIMEOUT_MS = 45000;
const DEFAULT_DECISION_TIMEOUT_MS = 180000;
const DEFAULT_STATUS_TIMEOUT_MS = 8000;

/** Reintentos técnicos acotados; solo para fallas transitorias (red/timeout/5xx). */
const MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 300;

const CIRCUIT_FAILURE_THRESHOLD = 5;
const CIRCUIT_COOLDOWN_MS = 30000;

type Endpoint = 'validate' | 'status' | 'decisions';
type RequestOutcome =
  'success' | 'client_error' | 'server_error' | 'timeout' | 'network_error';

const VALID_JOB_STATUSES: readonly PrecheckJobStatus[] = [
  'queued',
  'processing',
  'completed',
  'error',
  'timeout',
];

interface RequestContext {
  readonly endpoint: Endpoint;
  readonly method: 'get' | 'post';
  readonly path: string;
  readonly timeoutMs: number;
  readonly sessionId?: string;
  readonly jobId?: string;
}

/**
 * Cliente HTTP tipado backend → precheck-service (TASK-020, diseño técnico
 * v3 secciones 10.1 y 12.6.4). Solo transporta el contrato: nunca interpreta
 * umbrales de negocio y nunca disfraza una falla técnica de rechazo
 * comercial — ver `PrecheckTechnicalError`.
 */
@Injectable()
export class PrecheckClientService {
  private readonly logger = new Logger(PrecheckClientService.name);
  private readonly circuitBreaker: CircuitBreaker;

  constructor(private readonly config: ConfigService) {
    this.circuitBreaker = new CircuitBreaker({
      failureThreshold: CIRCUIT_FAILURE_THRESHOLD,
      cooldownMs: CIRCUIT_COOLDOWN_MS,
    });
  }

  /** POST /validate — AC1: devuelve el jobId del job creado, tipado. */
  async validate(
    req: PrecheckValidateRequest,
  ): Promise<PrecheckValidateResult> {
    // El contrato de precheck-service (servidor_fastapi.py ValidationRequest):
    // - lines: List[PortabilityLine] = [{number: string, type: string}]
    // - mode: "portabilidad_postpago" | "habilitacion" | "salto_rut"
    // Se pasa el request tal cual (sin adaptación de formato).
    const adapted: any = { ...req };
    const raw = await this.dispatch(
      {
        endpoint: 'validate',
        method: 'post',
        path: '/validate',
        timeoutMs: DEFAULT_VALIDATE_TIMEOUT_MS,
        sessionId: req.sessionId,
      },
      adapted,
    );
    return this.parseValidateResponse(raw);
  }

  /** GET /status/{jobId} — normaliza queue_position → queuePosition. */
  async getStatus(jobId: string): Promise<PrecheckStatusResult> {
    const raw = await this.dispatch({
      endpoint: 'status',
      method: 'get',
      path: `/status/${encodeURIComponent(jobId)}`,
      timeoutMs: DEFAULT_STATUS_TIMEOUT_MS,
      jobId,
    });
    return this.parseStatusResponse(raw, jobId);
  }

  /** GET /decisions/{jobId} — envelope discriminado por `mode` (transporte, sin lógica de negocio). */
  async getDecision(
    jobId: string,
    mode: PrecheckMode,
  ): Promise<PrecheckDecisionResult> {
    const raw = await this.dispatch({
      endpoint: 'decisions',
      method: 'get',
      path: `/decisions/${encodeURIComponent(jobId)}`,
      timeoutMs: DEFAULT_DECISION_TIMEOUT_MS,
      jobId,
    });
    return this.parseDecisionResponse(raw, jobId, mode);
  }

  // ---------------------------------------------------------------------
  // Transporte
  // ---------------------------------------------------------------------

  private async dispatch(
    ctx: RequestContext,
    body?: unknown,
  ): Promise<unknown> {
    const baseUrl = this.config.get<string>('PRECHECK_URL');
    if (!baseUrl) {
      throw new PrecheckTechnicalError(
        'CONFIG',
        'PRECHECK_URL no está configurado',
      );
    }

    try {
      return await this.circuitBreaker.execute(() =>
        this.performWithRetry(ctx, baseUrl, body),
      );
    } catch (error) {
      if (error instanceof CircuitOpenError) {
        this.logger.warn(`precheck circuit_open endpoint=${ctx.endpoint}`, {
          endpoint: ctx.endpoint,
          sessionId: ctx.sessionId,
        });
        throw new PrecheckTechnicalError(
          'CIRCUIT_OPEN',
          `precheck ${ctx.endpoint}: circuito abierto tras fallos previos`,
        );
      }
      throw error;
    }
  }

  private async performWithRetry(
    ctx: RequestContext,
    baseUrl: string,
    body: unknown,
  ): Promise<unknown> {
    const maxAttempts = MAX_RETRIES + 1;
    let lastError: PrecheckTechnicalError = new PrecheckTechnicalError(
      'NETWORK',
      `precheck ${ctx.endpoint} falló sin detalle`,
    );

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const start = Date.now();
      let outcome: RequestOutcome = 'success';
      let httpStatus: number | undefined;

      try {
        const headers = this.buildHeaders();
        const response = await axios.request({
          url: `${baseUrl}${ctx.path}`,
          method: ctx.method,
          data: body,
          timeout: ctx.timeoutMs,
          headers,
          validateStatus: () => true,
        });
        httpStatus = response.status;

        if (response.status >= 500) {
          outcome = 'server_error';
          lastError = new PrecheckTechnicalError(
            'HTTP_5XX',
            `precheck respondió ${response.status} en ${ctx.endpoint}`,
            { httpStatus: response.status },
          );
        } else if (response.status >= 400) {
          // 4xx: nunca se reintenta.
          this.logAttempt(
            ctx,
            attempt,
            Date.now() - start,
            'client_error',
            httpStatus,
          );
          throw new PrecheckTechnicalError(
            'BAD_RESPONSE',
            `precheck respondió ${response.status} en ${ctx.endpoint}`,
            { httpStatus: response.status },
          );
        } else {
          this.logAttempt(
            ctx,
            attempt,
            Date.now() - start,
            'success',
            httpStatus,
          );
          return response.data;
        }
      } catch (error) {
        if (error instanceof PrecheckTechnicalError) {
          // Ya logueado (caso 4xx arriba); no es transitorio, no reintenta.
          throw error;
        }
        const classified = this.classifyNetworkError(error, ctx.endpoint);
        outcome = classified.outcome;
        lastError = classified.error;
      }

      this.logAttempt(ctx, attempt, Date.now() - start, outcome, httpStatus);

      if (attempt < maxAttempts) {
        await this.delay(RETRY_BASE_DELAY_MS * attempt);
        continue;
      }
      throw lastError;
    }

    throw lastError;
  }

  private classifyNetworkError(
    error: unknown,
    endpoint: Endpoint,
  ): { outcome: 'timeout' | 'network_error'; error: PrecheckTechnicalError } {
    if (axios.isAxiosError(error)) {
      const isTimeout =
        error.code === 'ECONNABORTED' ||
        (typeof error.message === 'string' &&
          error.message.toLowerCase().includes('timeout'));
      if (isTimeout) {
        return {
          outcome: 'timeout',
          error: new PrecheckTechnicalError(
            'TIMEOUT',
            `precheck ${endpoint} agotó el tiempo de espera`,
            { cause: error },
          ),
        };
      }
    }
    return {
      outcome: 'network_error',
      error: new PrecheckTechnicalError(
        'NETWORK',
        `precheck ${endpoint} falló por red`,
        { cause: error },
      ),
    };
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * precheck-service no valida ningún header de autenticación en sus
   * endpoints — no hay token que mandar (mismo criterio que
   * RagSignalClassificationGateway: no pedirle a Vault un secreto que el
   * otro lado nunca exige).
   */
  private buildHeaders(): Record<string, string> {
    return { 'Content-Type': 'application/json' };
  }

  private logAttempt(
    ctx: RequestContext,
    attempt: number,
    elapsedMs: number,
    outcome: RequestOutcome,
    httpStatus?: number,
  ): void {
    const fields = {
      endpoint: ctx.endpoint,
      method: ctx.method,
      path: ctx.path,
      sessionId: ctx.sessionId,
      jobId: ctx.jobId,
      attempt,
      elapsedMs,
      outcome,
      httpStatus,
    };
    if (outcome === 'success') {
      this.logger.log(`precheck ${ctx.endpoint} ok`, fields);
    } else {
      this.logger.warn(`precheck ${ctx.endpoint} ${outcome}`, fields);
    }
  }

  // ---------------------------------------------------------------------
  // Parseo de respuestas (transporte tipado, sin interpretación de negocio)
  // ---------------------------------------------------------------------

  private parseValidateResponse(raw: unknown): PrecheckValidateResult {
    const obj = this.asRecord(raw, 'validate');
    const jobId = obj.jobId ?? obj.job_id;
    if (typeof jobId !== 'string' || !jobId) {
      throw new PrecheckTechnicalError(
        'BAD_RESPONSE',
        'respuesta de /validate sin jobId',
      );
    }
    return { jobId };
  }

  private parseStatusResponse(
    raw: unknown,
    jobId: string,
  ): PrecheckStatusResult {
    const obj = this.asRecord(raw, `status/${jobId}`);
    const status = obj.status;
    if (
      typeof status !== 'string' ||
      !VALID_JOB_STATUSES.includes(status as PrecheckJobStatus)
    ) {
      throw new PrecheckTechnicalError(
        'BAD_RESPONSE',
        `status desconocido en /status/${jobId}`,
      );
    }
    const queuePositionRaw = obj.queuePosition ?? obj.queue_position;
    const queuePosition =
      typeof queuePositionRaw === 'number' ? queuePositionRaw : undefined;
    return {
      status: status as PrecheckJobStatus,
      ...(queuePosition !== undefined ? { queuePosition } : {}),
    };
  }

  private parseDecisionResponse(
    raw: unknown,
    jobId: string,
    mode: PrecheckMode,
  ): PrecheckDecisionResult {
    const obj = this.asRecord(raw, `decisions/${jobId}`);
    const decision = obj.decision;
    if (
      decision === undefined ||
      decision === null ||
      typeof decision !== 'object'
    ) {
      throw new PrecheckTechnicalError(
        'BAD_RESPONSE',
        `respuesta de /decisions/${jobId} sin decision`,
      );
    }
    const resolvedJobId =
      typeof obj.jobId === 'string'
        ? obj.jobId
        : typeof obj.job_id === 'string'
          ? obj.job_id
          : jobId;
    const subscriber = this.parseSubscriberInfo(obj.subscriber);

    switch (mode) {
      case 'habilitacion':
      case 'portabilidad':
        return {
          mode,
          jobId: resolvedJobId,
          decision: decision as PrecheckCommercialDecision,
          subscriber,
        };
      case 'salto_rut': {
        // precheck-service (build_salto_rut_decision) devuelve checks/
        // creditLimit/riskScore/internalDebt/isEligible como hermanos de
        // `decision` (no anidados adentro) — parseRutScoringDecision
        // necesita el objeto completo (`obj`), no el sub-objeto `decision`
        // (que solo trae route/isEligible/failedChecks/reasonCode/
        // clientMessage). Pasar `decision` acá garantizaba BAD_RESPONSE
        // siempre (bug real, confirmado en vivo 2026-07-28: todo check
        // salto_rut/salto_rut_linea fallaba sin excepción).
        const { reasonCode, clientMessage } = this.extractReasonFields(
          decision as Record<string, unknown>,
        );
        return {
          mode,
          jobId: resolvedJobId,
          decision: {
            ...this.parseRutScoringDecision(obj, jobId),
            reasonCode,
            clientMessage,
          },
          subscriber,
        };
      }
      case 'salto_rut_linea': {
        // Mismo caso: precheck-service (build_salto_rut_linea_decision)
        // devuelve rutCheck/lineCheck como hermanos de `decision`, no
        // anidados adentro.
        const { reasonCode, clientMessage } = this.extractReasonFields(
          decision as Record<string, unknown>,
        );
        return {
          mode,
          jobId: resolvedJobId,
          decision: {
            ...this.parseSaltoRutLineaDecision(obj, jobId),
            reasonCode,
            clientMessage,
          },
          subscriber,
        };
      }
      default: {
        const exhaustive: never = mode;
        throw new PrecheckTechnicalError(
          'BAD_RESPONSE',
          `mode desconocido en /decisions/${jobId}: ${String(exhaustive)}`,
        );
      }
    }
  }

  /**
   * `subscriber` (2026-08-01, Frente 2 del alcance "salida de N8N, datos de
   * contacto y análisis de lead"): hermano de `decision` en el JSON crudo,
   * shape exacto de precheck-service's `extract_retrieve_subscriber`. Nunca
   * lanza — un `subscriber` ausente/malformado es simplemente `null` (no
   * hay dato usable, no es un error de contrato: precheck-service SIEMPRE
   * manda el campo, pero su contenido puede legítimamente no traer
   * identidad si APIX no la tenía).
   */
  private parseSubscriberInfo(raw: unknown): PrecheckSubscriberInfo | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const str = (v: unknown): string | null =>
      typeof v === 'string' && v !== '' ? v : null;
    const bool = (v: unknown): boolean => v === true;
    return {
      hasData: bool(obj.hasData),
      dataStatus:
        typeof obj.dataStatus === 'string' ? obj.dataStatus : 'unknown',
      hasName: bool(obj.hasName),
      hasLastName: bool(obj.hasLastName),
      hasFullName: bool(obj.hasFullName),
      hasUsableIdentity: bool(obj.hasUsableIdentity),
      name: str(obj.name),
      lastName: str(obj.lastName),
      fullName: str(obj.fullName),
      documentNumber: str(obj.documentNumber),
      customerRut: str(obj.customerRut),
      email: str(obj.email),
      address: str(obj.address),
      commune: str(obj.commune),
      region: str(obj.region),
    };
  }

  private parseRutScoringDecision(
    raw: unknown,
    jobId: string,
  ): PrecheckRutScoringDecision {
    if (!raw || typeof raw !== 'object') {
      throw new PrecheckTechnicalError(
        'BAD_RESPONSE',
        `decision de scoring RUT malformada en /decisions/${jobId}`,
      );
    }
    const obj = raw as Record<string, unknown>;
    const checks = obj.checks;
    if (
      !checks ||
      typeof checks !== 'object' ||
      typeof obj.isEligible !== 'boolean'
    ) {
      throw new PrecheckTechnicalError(
        'BAD_RESPONSE',
        `decision de scoring RUT malformada en /decisions/${jobId}`,
      );
    }
    const checksObj = checks as Record<string, unknown>;
    return {
      creditLimit: typeof obj.creditLimit === 'number' ? obj.creditLimit : null,
      riskScore: typeof obj.riskScore === 'number' ? obj.riskScore : null,
      internalDebt:
        typeof obj.internalDebt === 'number' ? obj.internalDebt : null,
      checks: {
        creditLimitOk: Boolean(checksObj.creditLimitOk),
        riskScoreOk: Boolean(checksObj.riskScoreOk),
        internalDebtOk: Boolean(checksObj.internalDebtOk),
      },
      isEligible: obj.isEligible,
      ...(typeof obj.isEligiblePortalIcon === 'boolean'
        ? { isEligiblePortalIcon: obj.isEligiblePortalIcon }
        : {}),
    };
  }

  private parseSaltoRutLineaDecision(
    raw: unknown,
    jobId: string,
  ): PrecheckSaltoRutLineaDecision {
    if (!raw || typeof raw !== 'object') {
      throw new PrecheckTechnicalError(
        'BAD_RESPONSE',
        `decision de salto_rut_linea malformada en /decisions/${jobId}`,
      );
    }
    const obj = raw as Record<string, unknown>;
    const rutCheckRaw = obj.rutCheck;
    const lineCheckRaw = obj.lineCheck;
    if (
      !rutCheckRaw ||
      typeof rutCheckRaw !== 'object' ||
      !lineCheckRaw ||
      typeof lineCheckRaw !== 'object'
    ) {
      throw new PrecheckTechnicalError(
        'BAD_RESPONSE',
        `decision de salto_rut_linea malformada en /decisions/${jobId}`,
      );
    }
    const lineCheckObj = lineCheckRaw as Record<string, unknown>;
    return {
      rutCheck: this.parseRutScoringDecision(rutCheckRaw, jobId),
      lineCheck: {
        code: String(lineCheckObj.code ?? ''),
        carrier: String(lineCheckObj.carrier ?? ''),
        description: String(lineCheckObj.description ?? ''),
        lineFeasibility: String(lineCheckObj.lineFeasibility ?? ''),
        isConfirmedMovistarPrepago: Boolean(
          lineCheckObj.isConfirmedMovistarPrepago,
        ),
      },
    };
  }

  /**
   * `decision.reasonCode`/`decision.clientMessage` — texto ya armado por
   * precheck-service (TASK-047, 2026-07-28), SIMPLIFICA lo reenvía tal cual
   * sin componer nada. Compartido por salto_rut y salto_rut_linea, que
   * ambos ponen estos dos campos en el mismo lugar del `decision` interior.
   */
  private extractReasonFields(decision: Record<string, unknown>): {
    reasonCode: string | null;
    clientMessage: string | null;
  } {
    return {
      reasonCode:
        typeof decision.reasonCode === 'string' ? decision.reasonCode : null,
      clientMessage:
        typeof decision.clientMessage === 'string'
          ? decision.clientMessage
          : null,
    };
  }

  private asRecord(raw: unknown, label: string): Record<string, unknown> {
    if (!raw || typeof raw !== 'object') {
      throw new PrecheckTechnicalError(
        'BAD_RESPONSE',
        `respuesta de /${label} malformada`,
      );
    }
    return raw as Record<string, unknown>;
  }
}
