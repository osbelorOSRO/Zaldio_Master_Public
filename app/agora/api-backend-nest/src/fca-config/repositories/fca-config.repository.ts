import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

export type FcaSessionRow = {
  session_key: string;
  display_name: string | null;
  enabled: boolean;
  fb_user_id: string | null;
  fb_user_name: string | null;
  app_state: string | null;
  updated_at: Date | null;
};

@Injectable()
export class FcaConfigRepository {
  constructor(private readonly prisma: PrismaService) {}

  findBySessionKey(sessionKey: string): Promise<FcaSessionRow | null> {
    return this.prisma.fca_session.findUnique({
      where: { session_key: sessionKey },
    });
  }

  findAll(): Promise<FcaSessionRow[]> {
    return this.prisma.fca_session.findMany({
      orderBy: { session_key: 'asc' },
    });
  }

  findAllEnabled(): Promise<FcaSessionRow[]> {
    return this.prisma.fca_session.findMany({
      where: { enabled: true },
      orderBy: { session_key: 'asc' },
    });
  }

  upsert(sessionKey: string, data: Record<string, unknown>) {
    return this.prisma.fca_session.upsert({
      where: { session_key: sessionKey },
      create: { session_key: sessionKey, ...data },
      update: data,
    });
  }

  delete(sessionKey: string) {
    return this.prisma.fca_session.delete({
      where: { session_key: sessionKey },
    });
  }
}
