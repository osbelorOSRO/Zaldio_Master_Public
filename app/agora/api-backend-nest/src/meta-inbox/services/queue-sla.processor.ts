import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Q_QUEUE_SLA } from '../../queues/queues.constants';
import { QueueAlertLevel, ThreadService } from './thread.service';

type QueueSlaJobData = {
  sessionId: string;
  level: QueueAlertLevel;
  queueEnteredAtMs: number;
};

/**
 * Worker de los avisos exactos de cruce de umbral de cola humana.
 * Los jobs los programa ThreadService al momento de entrar/permanecer en
 * cola; este worker solo reverifica y delega (la logica vive en el servicio).
 */
@Injectable()
@Processor(Q_QUEUE_SLA, { concurrency: 5 })
export class QueueSlaProcessor extends WorkerHost {
  private readonly logger = new Logger(QueueSlaProcessor.name);

  constructor(private readonly threads: ThreadService) {
    super();
  }

  async process(job: Job<QueueSlaJobData>) {
    if (job.name !== 'queue.sla.crossing') {
      this.logger.warn(
        `Job ignorado en ${Q_QUEUE_SLA}: name=${job.name}, id=${job.id}`,
      );
      return { status: 'ignored' };
    }

    const result = await this.threads.handleQueueSlaCrossing(job.data);
    this.logger.log(
      `QUEUE_SLA ${result} sessionId=${job.data.sessionId} level=${job.data.level} jobId=${job.id}`,
    );
    return { status: result };
  }
}
