import { Injectable } from '@nestjs/common';
import {
  Prisma,
  integration_type,
  type integration_config,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class IntegrationConfigRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<integration_config[]> {
    return this.prisma.integration_config.findMany({
      orderBy: { integration_type: 'asc' },
    });
  }

  upsert(
    type: integration_type,
    create: Omit<integration_config, 'id' | 'updated_at'>,
    update: Partial<integration_config>,
  ): Promise<integration_config> {
    return this.prisma.integration_config.upsert({
      where: { integration_type: type },
      create: create as Prisma.integration_configCreateInput,
      update: update as Prisma.integration_configUpdateInput,
    });
  }
}
