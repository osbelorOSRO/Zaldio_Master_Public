import type { Prisma } from '@prisma/client';
import type { ThreadEventInput } from '../services/thread-event.service';
import type { ThreadSelectorInput } from '../services/thread.service';
import type { PrismaService } from '../../database/prisma/prisma.service';

export const META_INBOX_GATEWAY = Symbol('META_INBOX_GATEWAY');

export interface IMetaInboxGateway {
  recordThreadEvent(
    input: ThreadEventInput,
    client?: PrismaService | Prisma.TransactionClient,
  ): Promise<void>;
  sendSystemText(
    input: ThreadSelectorInput & { text: string },
  ): Promise<unknown>;
}
