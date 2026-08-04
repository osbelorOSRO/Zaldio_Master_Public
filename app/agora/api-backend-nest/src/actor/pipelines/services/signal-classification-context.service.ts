import { Injectable } from '@nestjs/common';
import { ThreadEventService } from '../../../meta-inbox/services/thread-event.service';
import {
  SignalClassificationHistoryItem,
  SignalClassificationRequest,
} from '../interfaces/signal-classification-gateway.interface';
import { SignalClassificationContextRepository } from '../repositories/signal-classification-context.repository';

const MAX_HISTORY_ITEMS = 50;

@Injectable()
export class SignalClassificationContextService {
  constructor(
    private readonly repo: SignalClassificationContextRepository,
    private readonly threadEvent: ThreadEventService,
  ) {}

  async build(input: {
    externalEventId: string;
    eventKind: string;
    isEcho: boolean;
  }): Promise<SignalClassificationRequest> {
    const message = await this.repo.findMessageRefByExternalEventId(
      input.externalEventId,
    );

    if (!message?.sessionId) {
      throw new Error(
        `Missing thread_messages row for externalEventId=${input.externalEventId}`,
      );
    }

    const historyRows = await this.threadEvent.listMessages(message.sessionId);
    const history = historyRows
      .slice(-MAX_HISTORY_ITEMS)
      .map<SignalClassificationHistoryItem>((row) => ({
        session_id: row.sessionId,
        direction: row.direction,
        event_kind: row.eventKind,
        content_text: row.contentText,
        occurred_at: row.occurredAt.toISOString(),
      }));

    return {
      sessionId: message.sessionId,
      eventKind: input.eventKind || message.eventKind || 'unknown',
      isEcho: input.isEcho,
      history,
    };
  }
}
