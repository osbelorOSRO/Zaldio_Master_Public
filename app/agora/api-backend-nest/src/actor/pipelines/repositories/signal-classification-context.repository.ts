import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service';

export type SignalClassificationMessageRef = {
  sessionId: string;
  eventKind: string;
};

@Injectable()
export class SignalClassificationContextRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findMessageRefByExternalEventId(
    externalEventId: string,
  ): Promise<SignalClassificationMessageRef | null> {
    const rows = await this.prisma.$queryRawUnsafe<
      SignalClassificationMessageRef[]
    >(
      `SELECT
           session_id AS "sessionId",
           event_kind AS "eventKind"
         FROM thread_messages
         WHERE external_event_id = $1
         LIMIT 1`,
      externalEventId,
    );

    return rows[0] ?? null;
  }
}
