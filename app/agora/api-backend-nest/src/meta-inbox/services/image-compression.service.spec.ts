jest.mock('child_process', () => ({
  execFile: jest.fn(),
}));

import fs from 'fs';
import { execFile } from 'child_process';
import { BadRequestException } from '@nestjs/common';
import { ImageCompressionService } from './image-compression.service';

jest.mock('../../media/media-security', () => ({
  removeFileQuietly: jest.fn(),
}));

import { removeFileQuietly } from '../../media/media-security';

const mockedExecFile = execFile as unknown as jest.Mock;
const mockedRemoveFileQuietly = removeFileQuietly as jest.Mock;

describe('ImageCompressionService', () => {
  let service: ImageCompressionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ImageCompressionService({
      get: jest.fn().mockReturnValue(undefined),
    } as any);
    mockedExecFile.mockImplementation((_cmd, _args, cb) => cb(null));
    jest.spyOn(fs.promises, 'access').mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('comprime imagenes compatibles a jpg para mensajeria', async () => {
    jest
      .spyOn(fs.promises, 'stat')
      .mockResolvedValueOnce({ size: 2_000_000 } as fs.Stats)
      .mockResolvedValueOnce({ size: 350_000 } as fs.Stats);

    const result = await service.compressForMessaging({
      inputPath: '/tmp/agora-uploads/file.png',
      inputName: 'file.png',
      mimeType: 'image/png',
    });

    expect(mockedExecFile).toHaveBeenCalledWith(
      'ffmpeg',
      expect.arrayContaining([
        '-vf',
        expect.stringContaining('force_original_aspect_ratio=decrease'),
        '-q:v',
      ]),
      expect.any(Function),
    );
    expect(result).toEqual({
      outputPath: '/tmp/agora-uploads/file_wa.jpg',
      outputName: 'file_wa.jpg',
      mimeType: 'image/jpeg',
    });
    expect(mockedRemoveFileQuietly).toHaveBeenCalledWith(
      '/tmp/agora-uploads/file.png',
    );
  });

  it('omite gif para no romper animaciones', async () => {
    const result = await service.compressForMessaging({
      inputPath: '/tmp/agora-uploads/anim.gif',
      inputName: 'anim.gif',
      mimeType: 'image/gif',
    });

    expect(result).toBeNull();
    expect(mockedExecFile).not.toHaveBeenCalled();
  });

  it('usa original cuando la salida comprimida no reduce tamano', async () => {
    jest
      .spyOn(fs.promises, 'stat')
      .mockResolvedValueOnce({ size: 100_000 } as fs.Stats)
      .mockResolvedValueOnce({ size: 110_000 } as fs.Stats);

    const result = await service.compressForMessaging({
      inputPath: '/tmp/agora-uploads/file.jpg',
      inputName: 'file.jpg',
      mimeType: 'image/jpeg',
    });

    expect(result).toBeNull();
    expect(mockedRemoveFileQuietly).toHaveBeenCalledWith(
      '/tmp/agora-uploads/file_wa.jpg',
    );
  });

  it('limpia salida parcial y retorna error claro si ffmpeg falla', async () => {
    mockedExecFile.mockImplementation((_cmd, _args, cb) =>
      cb(new Error('ffmpeg failed')),
    );

    await expect(
      service.compressForMessaging({
        inputPath: '/tmp/agora-uploads/file.webp',
        inputName: 'file.webp',
        mimeType: 'image/webp',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockedRemoveFileQuietly).toHaveBeenCalledWith(
      '/tmp/agora-uploads/file_wa.jpg',
    );
  });
});
