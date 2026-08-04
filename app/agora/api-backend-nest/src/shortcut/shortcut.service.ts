import { Injectable, NotFoundException } from '@nestjs/common';
import { ShortcutRepository } from './repositories/shortcut.repository';
import { CreateShortcutDto } from './dto/create-shortcut.dto';
import { UpdateShortcutDto } from './dto/update-shortcut.dto';

@Injectable()
export class ShortcutService {
  constructor(private readonly repo: ShortcutRepository) {}

  create(data: CreateShortcutDto) {
    return this.repo.create(data);
  }

  findAll() {
    return this.repo.findAll();
  }

  async findOne(uuid: string) {
    const respuesta = await this.repo.findByUuid(uuid);
    if (!respuesta)
      throw new NotFoundException('Respuesta rápida no encontrada');
    return respuesta;
  }

  async update(uuid: string, data: UpdateShortcutDto) {
    const respuesta = await this.repo.findByUuid(uuid);
    if (!respuesta)
      throw new NotFoundException('Respuesta rápida no encontrada');

    return this.repo.update(uuid, data);
  }

  async remove(uuid: string) {
    const respuesta = await this.repo.findByUuid(uuid);
    if (!respuesta)
      throw new NotFoundException('Respuesta rápida no encontrada');

    await this.repo.delete(uuid);

    return { message: 'Respuesta rápida eliminada correctamente' };
  }
}
