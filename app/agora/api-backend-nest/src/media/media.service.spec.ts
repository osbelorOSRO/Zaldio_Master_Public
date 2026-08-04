import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { MediaService } from './media.service';
import { MediaGalleryRepository } from './repositories/media-gallery.repository';
import { MINIO_GATEWAY } from '../minio/interfaces/minio-gateway.interface';
import { PrismaService } from '../database/prisma/prisma.service';

const mockMinio = { uploadFile: jest.fn(), uploadFileToBucket: jest.fn() };
const mockPrisma = { $queryRawUnsafe: jest.fn() };

describe('MediaService.procesarArchivo', () => {
  let service: MediaService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MediaService,
        MediaGalleryRepository,
        { provide: MINIO_GATEWAY, useValue: mockMinio },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get(MediaService);
  });

  it('rechaza cuando no se envía archivo', async () => {
    await expect(
      service.procesarArchivo(undefined as never, 'actor-001', 'imagen'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza cuando actorId está ausente', async () => {
    await expect(
      service.procesarArchivo(
        { path: '/tmp/foo' } as Express.Multer.File,
        '',
        'imagen',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza cuando actorId excede 255 caracteres', async () => {
    await expect(
      service.procesarArchivo(
        { path: '/tmp/foo' } as Express.Multer.File,
        'a'.repeat(256),
        'imagen',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza cuando tipo es inválido', async () => {
    await expect(
      service.procesarArchivo(
        { path: '/tmp/foo' } as Express.Multer.File,
        'actor-001',
        'sticker',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
