import { StickersController } from './stickers.controller';

describe('StickersController', () => {
  const minio = {
    listBucketFiles: jest.fn(),
  };

  const controller = new StickersController(minio as any);

  beforeEach(() => jest.clearAllMocks());

  it('listar devuelve los archivos del bucket stickers', async () => {
    minio.listBucketFiles.mockResolvedValue([{ name: 'hola.webp' }]);

    await expect(controller.listar()).resolves.toEqual([{ name: 'hola.webp' }]);
    expect(minio.listBucketFiles).toHaveBeenCalledWith('stickers');
  });
});
