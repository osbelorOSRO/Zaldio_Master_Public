import { Injectable } from '@nestjs/common';
import {
  Prisma,
  provider_type,
  meta_object_type,
  pipeline_type,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

export interface ActorEventCreateData {
  externalEventId: string;
  actorExternalId: string;
  provider: string;
  objectType: string;
  pipeline: string;
  eventType: string;
  payload: unknown;
  occurredAt: Date;
}

@Injectable()
export class ActorEventsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: ActorEventCreateData) {
    return this.prisma.event_history.create({
      data: {
        external_event_id: data.externalEventId,
        actor_external_id: data.actorExternalId,
        // Casts en el boundary de Prisma: los valores ya vienen validados por
        // @IsIn en los DTOs de envelope; aquí solo se afina el tipo a los enums.
        provider: data.provider as provider_type,
        object_type: data.objectType as meta_object_type,
        pipeline: data.pipeline as pipeline_type,
        event_type: data.eventType,
        // El tipo Json de Prisma (InputJsonValue) es demasiado estricto para `unknown`.
        payload: data.payload as Prisma.InputJsonValue,
        occurred_at: data.occurredAt,
      },
    });
  }
}
