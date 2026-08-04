import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class MetaConfigRepository {
  constructor(private readonly prisma: PrismaService) {}

  findConfigRow(): Promise<Record<string, unknown>[]> {
    return this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT * FROM meta_app_config WHERE id = 1 LIMIT 1`,
    );
  }

  upsertConfigRow(fields: string[], values: unknown[]): Promise<unknown> {
    const setClauses = fields.map((f, i) => `${f} = $${i + 1}`).join(', ');
    return this.prisma.$queryRawUnsafe(
      `INSERT INTO meta_app_config (id, ${fields.join(', ')}, updated_at)
       VALUES (1, ${fields.map((_, i) => `$${i + 1}`).join(', ')}, NOW())
       ON CONFLICT (id) DO UPDATE SET ${setClauses}, updated_at = NOW()`,
      ...values,
    );
  }
}
