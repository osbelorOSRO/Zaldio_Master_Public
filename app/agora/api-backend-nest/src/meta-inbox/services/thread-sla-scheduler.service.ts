import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Q_QUEUE_SLA } from '../../queues/queues.constants';
import {
  getQueueThresholdsMs,
  projectQueueSlaDeadline,
} from './thread-schedule-sla.utils';
import type {
  QueueAlertLevel,
  ThreadAssignmentSettings,
} from './thread-schedule-sla.utils';

@Injectable()
export class ThreadSlaSchedulerService {
  private readonly logger = new Logger(ThreadSlaSchedulerService.name);

  constructor(
    @InjectQueue(Q_QUEUE_SLA)
    private readonly queue: Queue,
  ) {}

  /**
   * Programa los avisos exactos de cruce de umbral (warning/critical) para un
   * hilo en cola humana. Idempotente: el jobId incluye el epoch de entrada a
   * cola, así reintentos o re-emisiones del mismo episodio no duplican jobs.
   * Nunca interrumpe el flujo principal: cualquier error queda solo en log.
   *
   * El `sessionId` (p.ej. `BAILEYS:WHATSAPP:...`) trae `:` por convención, y
   * BullMQ rechaza un jobId personalizado con `:` salvo que tenga
   * exactamente 2 (reservado para sus propios jobs repetibles) — por eso
   * `buildJobId` codifica cada parte variable con `encodeURIComponent`
   * (elimina cualquier `:` u otro carácter especial, de forma
   * determinística y sin colisiones entre sessionId distintos) y las une
   * con `_`, nunca con `:` — el jobId resultante no tiene ningún `:`.
   */
  async scheduleForThread(
    thread: {
      sessionId: string;
      attentionMode: string | null | undefined;
      assignedUserId: number | null | undefined;
      queueEnteredAt: Date | string | null | undefined;
    },
    settings: ThreadAssignmentSettings,
  ): Promise<void> {
    try {
      if (
        String(thread.attentionMode || '').toUpperCase() !== 'HUMAN' ||
        thread.assignedUserId ||
        !thread.queueEnteredAt
      ) {
        return;
      }
      const queueEnteredAt = new Date(thread.queueEnteredAt as string | Date);
      if (Number.isNaN(queueEnteredAt.getTime())) return;

      const { warningMs, criticalMs } = getQueueThresholdsMs(settings);
      const enteredMs = queueEnteredAt.getTime();
      const now = Date.now();

      const targets: Array<{ level: QueueAlertLevel; businessMs: number }> = [
        { level: 'warning', businessMs: warningMs },
        { level: 'critical', businessMs: criticalMs },
      ];

      for (const target of targets) {
        const deadline = projectQueueSlaDeadline(
          queueEnteredAt,
          settings,
          target.businessMs,
        );
        if (!deadline) continue;
        await this.queue.add(
          'queue.sla.crossing',
          {
            sessionId: thread.sessionId,
            level: target.level,
            queueEnteredAtMs: enteredMs,
          },
          {
            jobId: this.buildJobId(thread.sessionId, target.level, enteredMs),
            delay: Math.max(0, deadline.getTime() - now),
            attempts: 1,
            removeOnComplete: 1000,
            removeOnFail: 1000,
          },
        );
      }
    } catch (error) {
      this.logger.warn(
        `queue-sla schedule fallo sessionId=${thread.sessionId}: ${String(error)}`,
      );
    }
  }

  async addRescheduleJob(
    data: {
      sessionId: string;
      level: QueueAlertLevel;
      queueEnteredAtMs: number;
    },
    deadline: Date,
  ): Promise<void> {
    await this.queue.add('queue.sla.crossing', data, {
      jobId: this.buildJobId(
        data.sessionId,
        data.level,
        data.queueEnteredAtMs,
        deadline.getTime(),
      ),
      delay: Math.max(1000, deadline.getTime() - Date.now()),
      attempts: 1,
      removeOnComplete: 1000,
      removeOnFail: 1000,
    });
  }

  /**
   * jobId determinístico y siempre libre de `:` — ver docstring de la
   * clase. Cada parte se codifica individualmente (`encodeURIComponent`)
   * antes de unirse con `_`, así que ningún carácter dentro de una parte
   * puede introducir un `:` (u otro separador ambiguo) en el resultado.
   */
  private buildJobId(...parts: ReadonlyArray<string | number>): string {
    return [
      'queue-sla',
      ...parts.map((part) => encodeURIComponent(String(part))),
    ].join('_');
  }
}
