import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThreadEventService } from '../../meta-inbox/services/thread-event.service';
import { ServiceAvailabilityRepository } from './repositories/service-availability.repository';

const PRECHECK_TIMEOUT_MS = 2000;

@Injectable()
export class ServiceAvailabilityService {
  private readonly logger = new Logger(ServiceAvailabilityService.name);
  private readonly precheckUrl: string | undefined;

  constructor(
    private readonly repo: ServiceAvailabilityRepository,
    private readonly threadEvent: ThreadEventService,
    private readonly config: ConfigService,
  ) {
    this.precheckUrl = this.config.get<string>('PRECHECK_URL');
  }

  private resolveThread(actorExternalId: string) {
    return this.repo.findOpenThreadByActor(actorExternalId);
  }

  recordSignalClassification(input: {
    actorExternalId: string;
    externalEventId: string;
    ok: boolean;
    statusCode: number;
    source: 'RAG';
  }): void {
    this.recordIntegrationEvent({
      actorExternalId: input.actorExternalId,
      externalEventId: input.externalEventId,
      eventType: 'SIGNAL_CLASSIFICATION',
      dedupeKey: `SIGNAL_CLASSIFICATION:${input.externalEventId}`,
      metadata: {
        ok: input.ok,
        status_code: input.statusCode,
        source: input.source,
      },
    });
  }

  private recordIntegrationEvent(input: {
    actorExternalId: string;
    externalEventId: string;
    eventType: string;
    dedupeKey: string;
    metadata: Record<string, unknown>;
  }): void {
    void this.resolveThread(input.actorExternalId)
      .then((thread) => {
        if (!thread) return;
        return this.threadEvent.recordThreadEvent({
          sessionId: thread.sessionId,
          threadId: thread.threadId,
          actorExternalId: input.actorExternalId,
          objectType: thread.objectType,
          sourceChannel: thread.sourceChannel,
          eventType: input.eventType,
          eventSource: 'SYSTEM',
          externalEventId: input.externalEventId,
          metadata: input.metadata,
          dedupeKey: input.dedupeKey,
        });
      })
      .catch((e) =>
        this.logger.warn(
          `recordIntegrationEvent failed type=${input.eventType}: ${e?.message}`,
        ),
      );
  }

  pingPrecheck(actorExternalId: string, externalEventId: string): void {
    if (!this.precheckUrl) return;

    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PRECHECK_TIMEOUT_MS);

    void Promise.all([
      fetch(`${this.precheckUrl}/health`, { signal: controller.signal })
        .then(async (res) => {
          clearTimeout(timer);
          const body = await res.json().catch(() => ({}));
          return {
            available:
              body.status === 'ok' && (body.workers_available ?? 0) > 0,
            workers: body.workers_available ?? 0,
          };
        })
        .catch(() => {
          clearTimeout(timer);
          return { available: false, workers: 0 };
        }),
      this.resolveThread(actorExternalId),
    ])
      .then(([health, thread]) => {
        if (!thread) return;
        return this.threadEvent.recordThreadEvent({
          sessionId: thread.sessionId,
          threadId: thread.threadId,
          actorExternalId,
          objectType: thread.objectType,
          sourceChannel: thread.sourceChannel,
          eventType: 'PRECHECK_PING',
          eventSource: 'SYSTEM',
          externalEventId,
          metadata: {
            available: health.available,
            workers_available: health.workers,
            latency_ms: Date.now() - start,
          },
          dedupeKey: `PRECHECK_PING:${externalEventId}`,
        });
      })
      .catch((e) => this.logger.warn(`pingPrecheck failed: ${e?.message}`));
  }
}
