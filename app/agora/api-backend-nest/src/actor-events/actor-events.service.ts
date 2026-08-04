import { Injectable, Logger } from '@nestjs/common';
import { ActorEventsRepository } from './repositories/actor-events.repository';

/** Envelope canónico de un evento entrante a registrar en event_history. */
export interface ActorEventInput {
  externalEventId: string;
  actorExternalId: string;
  provider: string;
  objectType: string;
  pipeline: string;
  eventType: string;
  payload: unknown;
  occurredAt: string | Date;
}

@Injectable()
export class ActorEventsService {
  private readonly logger = new Logger(ActorEventsService.name);

  constructor(private readonly repo: ActorEventsRepository) {}

  async registerEvent(jobData: ActorEventInput) {
    try {
      await this.repo.create({
        externalEventId: jobData.externalEventId,
        actorExternalId: jobData.actorExternalId,
        provider: jobData.provider,
        objectType: jobData.objectType,
        pipeline: jobData.pipeline,
        eventType: jobData.eventType,
        payload: jobData.payload,
        occurredAt: new Date(jobData.occurredAt),
      });

      this.logger.log(`Evento registrado: ${jobData.externalEventId}`);
    } catch (error: any) {
      /**
       * idempotencia DB
       * si ya existe → ignorar
       */
      if (error.code === 'P2002') {
        this.logger.warn('Evento duplicado ignorado');
        return;
      }

      throw error;
    }
  }
}
