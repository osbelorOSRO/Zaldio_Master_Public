import { createHash } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { isTerminalCheckpointStatus } from '../constants/checkpoint.constants';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import { SimplificaCheckpointRepository } from '../repositories/checkpoint.repository';
import {
  SimplificaBootstrapRepository,
  ThreadIdentityRow,
} from '../repositories/bootstrap.repository';
import { SimplificaProcessedEventRepository } from '../repositories/processed-event.repository';
import { SimplificaHandoffRequestDto } from '../dto/handoff.dto';

export interface HandoffResponse {
  handoffId: string;
  status: 'created';
}

/**
 * Namespace fijo para derivar el `handoffId` (UUIDv5) a partir del
 * `idempotencyKey`. Al ser determinista, un reintento con la misma clave
 * recalcula el MISMO handoffId sin necesidad de persistirlo — el ledger de
 * eventos procesados (`simplifica_processed_events`) no tiene columna para
 * guardarlo y no se agrega tabla (handoff.active es DERIVADO, sección 16.5).
 */
const SIMPLIFICA_HANDOFF_NAMESPACE = '7b3f5a9c-1d2e-4f6a-8b0c-5e7d9f1a2c4b';

/** UUIDv5 (RFC 4122) determinista a partir de un nombre + namespace. */
function deterministicUuidV5(name: string, namespace: string): string {
  const nsBytes = Buffer.from(namespace.replace(/-/g, ''), 'hex');
  const hash = createHash('sha1')
    .update(nsBytes)
    .update(Buffer.from(name, 'utf8'))
    .digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // versión 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variante RFC 4122
  const hex = bytes.toString('hex');
  return (
    `${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-` +
    `${hex.substring(16, 20)}-${hex.substring(20)}`
  );
}

/**
 * POST /simplifica/v1/handoffs (sección 16.5 / TASK-028). Registra la traza
 * idempotente del handoff y cierra el checkpoint. No proyecta el hilo.
 *
 * La única fuente de verdad para la proyección al panel es el commit de
 * decisión (`ThreadProjectionMapper` dentro de
 * `SimplificaDecisionCommitRepository`): `CREATE_HANDOFF` debe haber dejado
 * `threads.attention_mode = HUMAN` y `threads.thread_stage = payload.currentNode`
 * antes de que el outbox llame a este endpoint. Este servicio valida esa
 * proyección; si falta, falla con 409 HANDOFF_PROJECTION_MISSING. No usa
 * ThreadControlUseCase ni MetaInboxService como respaldo.
 *
 *  - checkpoint terminal `handed_off` vía `SimplificaCheckpointRepository`.
 *  - idempotencia vía el ledger `simplifica_processed_events`, keyed por
 *    `idempotencyKey`.
 *
 * Misma `idempotencyKey` reenviada → mismo `handoffId`, sin segundo registro.
 */
@Injectable()
export class SimplificaHandoffService {
  private readonly logger = new Logger('SimplificaHandoffService');

  constructor(
    private readonly threads: SimplificaBootstrapRepository,
    private readonly checkpoints: SimplificaCheckpointRepository,
    private readonly processedEvents: SimplificaProcessedEventRepository,
  ) {}

  async createHandoff(
    dto: SimplificaHandoffRequestDto,
  ): Promise<HandoffResponse> {
    const eventId = `handoff:${dto.idempotencyKey}`;
    const handoffId = deterministicUuidV5(
      dto.idempotencyKey,
      SIMPLIFICA_HANDOFF_NAMESPACE,
    );

    const thread = await this.threads.findThreadBySessionId(dto.sessionId);
    if (!thread) {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        'Hilo no encontrado para el sessionId dado',
        { sessionId: dto.sessionId },
      );
    }

    // 1) Replay de mi PROPIA clave: el handoff ya fue registrado antes.
    //    Re-aplico solo el cierre de checkpoint (idempotente) por si un intento
    //    previo quedó a medias, y devuelvo el mismo handoffId.
    const existing = await this.processedEvents.findByEventId(eventId);
    if (existing) {
      await this.markCheckpointHandedOff(dto.sessionId);
      return { handoffId, status: 'created' };
    }

    this.assertProjectionAlreadyApplied(thread, dto);

    // 2) Primer handoff para esta clave. El insert es la guarda atómica: si
    //    una petición concurrente con la MISMA clave ganó la carrera, aquí
    //    devuelve 'duplicate' → tratamos como replay.
    const inserted = await this.processedEvents.insertIfNew({
      eventId,
      sessionId: dto.sessionId,
      commercialCheckId: null,
      outcome: 'applied',
      reason: null,
    });
    if (inserted.outcome === 'duplicate') {
      await this.markCheckpointHandedOff(dto.sessionId);
      return { handoffId, status: 'created' };
    }

    this.logger.log(
      `handoff creado sessionId=${dto.sessionId} reason=${dto.reason} handoffId=${handoffId}`,
    );

    await this.markCheckpointHandedOff(dto.sessionId);
    return { handoffId, status: 'created' };
  }

  private assertProjectionAlreadyApplied(
    thread: ThreadIdentityRow,
    dto: SimplificaHandoffRequestDto,
  ): void {
    if (
      thread.attentionMode === 'HUMAN' &&
      thread.threadStage === dto.payload.currentNode
    ) {
      return;
    }

    throw new SimplificaDomainException(
      'HANDOFF_PROJECTION_MISSING',
      'El commit de decisión no proyectó el handoff en threads; /handoffs no corrige la proyección',
      {
        sessionId: dto.sessionId,
        currentAttentionMode: thread.attentionMode,
        expectedAttentionMode: 'HUMAN',
        currentThreadStage: thread.threadStage,
        expectedThreadStage: dto.payload.currentNode,
      },
    );
  }

  /**
   * Único efecto permitido en este endpoint: cerrar el checkpoint como
   * terminal `handed_off`. Si ya es terminal, no se re-escribe.
   */
  private async markCheckpointHandedOff(sessionId: string): Promise<void> {
    const checkpoint = await this.checkpoints.findBySessionId(sessionId);
    if (checkpoint && !isTerminalCheckpointStatus(checkpoint.status)) {
      await this.checkpoints.markTerminal({
        sessionId,
        expectedRevision: Number(checkpoint.revision),
        terminalStatus: 'handed_off',
      });
    }
  }
}
