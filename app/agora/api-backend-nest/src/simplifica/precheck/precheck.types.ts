/**
 * Contrato HTTP tipado backend → precheck-service (diseño técnico v3,
 * secciones 10.1 y 12.6.4). Contrato validado en vivo contra el servicio real
 * el 2026-07-20 para los 4 checkTypes independientes: habilitacion,
 * portabilidad, salto_rut, salto_rut_linea.
 *
 * Este archivo solo transporta el contrato (tipos). La interpretación de
 * negocio (umbrales, reasonCodes, elegibilidad final) vive en tareas
 * posteriores (TASK-021/022), nunca en el cliente HTTP.
 */

export type PrecheckMode =
  'habilitacion' | 'portabilidad' | 'salto_rut' | 'salto_rut_linea';

export type PrecheckValidationType = 'monoLine' | 'multiLine' | 'saltoMovistar';

export type PrecheckLineType = 'postpago' | 'prepago';

export interface PrecheckLine {
  readonly number: string;
  readonly type: PrecheckLineType;
}

interface PrecheckValidateRequestBase {
  readonly sessionId: string;
  readonly rut: string;
}

/** mode "habilitacion": monoLine, sin `lines`. */
export interface HabilitacionValidateRequest extends PrecheckValidateRequestBase {
  readonly mode: 'habilitacion';
  readonly validationType: 'monoLine';
  readonly lineCount?: number;
}

/** mode "portabilidad": monoLine/multiLine, `lines` por línea (postpago|prepago). */
export interface PortabilidadValidateRequest extends PrecheckValidateRequestBase {
  readonly mode: 'portabilidad';
  readonly validationType: 'monoLine' | 'multiLine';
  readonly lines: readonly PrecheckLine[];
  /** Cantidad declarada por el cliente; Precheck solo la usa en monoLine para
   * tolerancia de deuda de compania donante cuando se evaluo una linea pero el
   * cliente dijo que portaria mas. */
  readonly lineCount?: number;
}

/** mode "salto_rut": saltoMovistar, sin `lines` (Check 1 únicamente). */
export interface SaltoRutValidateRequest extends PrecheckValidateRequestBase {
  readonly mode: 'salto_rut';
  readonly validationType: 'saltoMovistar';
}

/** mode "salto_rut_linea": saltoMovistar, una sola línea prepago (Check 1 + Check 2). */
export interface SaltoRutLineaValidateRequest extends PrecheckValidateRequestBase {
  readonly mode: 'salto_rut_linea';
  readonly validationType: 'saltoMovistar';
  readonly lines: readonly [PrecheckLine];
}

/** Unión discriminada por `mode` — impide construir un request inconsistente. */
export type PrecheckValidateRequest =
  | HabilitacionValidateRequest
  | PortabilidadValidateRequest
  | SaltoRutValidateRequest
  | SaltoRutLineaValidateRequest;

/**
 * AC1: POST /validate devuelve un jobId; el cliente lo expone tipado.
 */
export interface PrecheckValidateResult {
  readonly jobId: string;
}

export type PrecheckJobStatus =
  'queued' | 'processing' | 'completed' | 'error' | 'timeout';

/** GET /status/{jobId} — mismo shape para los 4 checkTypes. */
export interface PrecheckStatusResult {
  readonly status: PrecheckJobStatus;
  readonly queuePosition?: number;
}

/** Los 3 checks del RUT (scoring APIX). */
export interface PrecheckRutChecks {
  readonly creditLimitOk: boolean;
  readonly riskScoreOk: boolean;
  readonly internalDebtOk: boolean;
}

/**
 * Decision de scoring de RUT (salto_rut y sub-objeto rutCheck de
 * salto_rut_linea). `isEligiblePortalIcon` es informativo y NO participa en
 * `isEligible` (sección 12.6.4).
 */
export interface PrecheckRutScoringDecision {
  readonly creditLimit: number | null;
  readonly riskScore: number | null;
  readonly internalDebt: number | null;
  readonly checks: PrecheckRutChecks;
  readonly isEligible: boolean;
  readonly isEligiblePortalIcon?: boolean;
  /**
   * Texto ya armado por precheck-service para el cliente final (2026-07-28,
   * TASK-047) — SIMPLIFICA lo reenvía tal cual, nunca lo compone. Solo
   * poblado cuando esta decisión viaja sola (mode `salto_rut`); cuando este
   * tipo se usa como el `rutCheck` de `PrecheckSaltoRutLineaDecision`, el
   * motivo vive en el `decision` exterior, no acá.
   */
  readonly reasonCode?: string | null;
  readonly clientMessage?: string | null;
}

/** Check 2 (sobre el número) para salto_rut_linea. */
export interface PrecheckLineCheck {
  readonly code: string;
  readonly carrier: string;
  readonly description: string;
  readonly lineFeasibility: string;
  readonly isConfirmedMovistarPrepago: boolean;
}

export interface PrecheckSaltoRutLineaDecision {
  readonly rutCheck: PrecheckRutScoringDecision;
  readonly lineCheck: PrecheckLineCheck;
  /** Mismo criterio que PrecheckRutScoringDecision.clientMessage — texto
   * armado por precheck-service, cubre tanto el rechazo de RUT (Check 1)
   * como el de línea no confirmada (Check 2). */
  readonly reasonCode?: string | null;
  readonly clientMessage?: string | null;
}

/**
 * Habilitación y portabilidad tienen su propio shape, dueño en
 * precheck-service (`build_commercial_precheck_decision` /
 * `build_portability_postpaid_decision`). El cliente lo transporta crudo pero
 * tipado como payload de decisión; las tareas consumidoras lo interpretan.
 */
export type PrecheckCommercialDecision = Readonly<Record<string, unknown>>;

/**
 * `subscriber` — dato comercial real de APIX (`retrieveSubscriber2`), ya
 * presente como hermano de `decision` en el JSON crudo que precheck-service
 * devuelve para los 4 modos (`extract_retrieve_subscriber`, servidor_fastapi.py),
 * pero nunca antes transportado por este cliente — se agrega 2026-08-01
 * (alcance "salida de N8N, datos de contacto y análisis de lead", Frente 2:
 * Zaldio_Master/simplifica/alcance_salida_n8n_contacto_lead_v1.md). Shape
 * exacto de `extract_retrieve_subscriber`'s return dict — nunca se inventa
 * un campo que precheck-service no devuelve.
 */
export interface PrecheckSubscriberInfo {
  readonly hasData: boolean;
  readonly dataStatus: string;
  readonly hasName: boolean;
  readonly hasLastName: boolean;
  readonly hasFullName: boolean;
  readonly hasUsableIdentity: boolean;
  readonly name: string | null;
  readonly lastName: string | null;
  readonly fullName: string | null;
  readonly documentNumber: string | null;
  readonly customerRut: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly commune: string | null;
  readonly region: string | null;
}

/**
 * GET /decisions/{jobId} — envelope discriminado por `mode`. El endpoint rutea
 * por mode internamente; el consumidor pasa el mode esperado para parsear la
 * decisión con el tipo correcto. `subscriber` es `null` cuando precheck-service
 * no trajo ningún dato usable de APIX para ese RUT (ver
 * PrecheckSubscriberInfo.hasUsableIdentity) — nunca un objeto inventado.
 */
export type PrecheckDecisionResult =
  | {
      readonly mode: 'habilitacion';
      readonly jobId: string;
      readonly decision: PrecheckCommercialDecision;
      readonly subscriber: PrecheckSubscriberInfo | null;
    }
  | {
      readonly mode: 'portabilidad';
      readonly jobId: string;
      readonly decision: PrecheckCommercialDecision;
      readonly subscriber: PrecheckSubscriberInfo | null;
    }
  | {
      readonly mode: 'salto_rut';
      readonly jobId: string;
      readonly decision: PrecheckRutScoringDecision;
      readonly subscriber: PrecheckSubscriberInfo | null;
    }
  | {
      readonly mode: 'salto_rut_linea';
      readonly jobId: string;
      readonly decision: PrecheckSaltoRutLineaDecision;
      readonly subscriber: PrecheckSubscriberInfo | null;
    };
