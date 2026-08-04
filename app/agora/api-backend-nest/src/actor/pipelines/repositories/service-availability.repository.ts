import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service';

export type ThreadRefRow = {
  sessionId: string;
  threadId: string | null;
  objectType: string;
  sourceChannel: string | null;
};

@Injectable()
export class ServiceAvailabilityRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findOpenThreadByActor(
    actorExternalId: string,
  ): Promise<ThreadRefRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<ThreadRefRow[]>(
      `SELECT session_id AS "sessionId", id AS "threadId", object_type AS "objectType", source_channel AS "sourceChannel"
       FROM threads
       WHERE actor_external_id = $1
         AND thread_status = 'OPEN'
       ORDER BY updated_at DESC
       LIMIT 1`,
      actorExternalId,
    );
    return rows[0] ?? null;
  }
}
