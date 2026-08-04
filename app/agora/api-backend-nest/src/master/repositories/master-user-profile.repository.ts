import { Injectable } from '@nestjs/common';
import { MasterPrismaService } from '../master-prisma.service';

@Injectable()
export class MasterUserProfileRepository {
  constructor(private readonly prisma: MasterPrismaService) {}

  async findPhotoUrl(userId: number): Promise<string | null> {
    const usuario = await this.prisma.usuarios.findUnique({
      where: { id: userId },
      select: { photo_url: true },
    });
    return usuario?.photo_url ?? null;
  }

  async updatePhotoUrl(userId: number, photoUrl: string): Promise<void> {
    await this.prisma.usuarios.update({
      where: { id: userId },
      data: { photo_url: photoUrl },
    });
  }

  async clearPhotoUrl(userId: number): Promise<void> {
    await this.prisma.usuarios.update({
      where: { id: userId },
      data: { photo_url: null },
    });
  }
}
