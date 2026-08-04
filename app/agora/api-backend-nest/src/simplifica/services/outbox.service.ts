import { Injectable } from '@nestjs/common';
import { SimplificaOutboxRepository } from '../repositories/outbox.repository';

@Injectable()
export class SimplificaOutboxService {
  constructor(private readonly repo: SimplificaOutboxRepository) {}

  claim(limit = 32, staleInFlightSeconds = 30) {
    return this.repo.claimReady(
      Math.min(Math.max(limit, 1), 100),
      Math.min(Math.max(staleInFlightSeconds, 1), 3600),
    );
  }

  complete(
    actionId: string,
    status: 'delivered' | 'failed' | 'dead_letter',
    nextAttemptAt?: string,
  ) {
    return this.repo.complete(
      actionId,
      status,
      nextAttemptAt ? new Date(nextAttemptAt) : undefined,
    );
  }
}
