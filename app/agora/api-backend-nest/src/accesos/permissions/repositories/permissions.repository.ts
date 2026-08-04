import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service';

@Injectable()
export class PermissionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAllByNames(names: readonly string[]) {
    return this.prisma.permiso.findMany({
      where: { nombre: { in: [...names] } },
      orderBy: { id: 'asc' },
    });
  }
}
