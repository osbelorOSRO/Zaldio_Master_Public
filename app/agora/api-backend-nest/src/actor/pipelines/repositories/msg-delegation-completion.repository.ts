import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';

@Injectable()
export class MsgDelegationCompletionRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  findScoringRuleDelta(
    tx: Prisma.TransactionClient,
    signalType: string,
  ): Promise<Array<{ delta: unknown }>> {
    return tx.$queryRaw<Array<{ delta: unknown }>>`
      select delta
      from signal_scoring_rules
      where signal_type = ${signalType}
        and is_active = true
      limit 1
    `;
  }
}
