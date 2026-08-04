import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateShortcutDto } from '../dto/create-shortcut.dto';
import { UpdateShortcutDto } from '../dto/update-shortcut.dto';

@Injectable()
export class ShortcutRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: CreateShortcutDto) {
    return this.prisma.respuestas_rapidas.create({ data });
  }

  findAll() {
    return this.prisma.respuestas_rapidas.findMany();
  }

  findByUuid(uuid: string) {
    return this.prisma.respuestas_rapidas.findUnique({ where: { uuid } });
  }

  update(uuid: string, data: UpdateShortcutDto) {
    return this.prisma.respuestas_rapidas.update({ where: { uuid }, data });
  }

  delete(uuid: string) {
    return this.prisma.respuestas_rapidas.delete({ where: { uuid } });
  }
}
