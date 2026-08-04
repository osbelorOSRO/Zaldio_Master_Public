import { EventEmitter } from 'events';
import { ConfigService } from '@nestjs/config';
import { MinioService } from './minio.service';

const mockBucketExists = jest.fn();
const mockListObjects = jest.fn();
const mockMakeBucket = jest.fn();
const mockPutObject = jest.fn();

jest.mock('minio', () => ({
  Client: jest.fn().mockImplementation(() => ({
    bucketExists: mockBucketExists,
    listObjects: mockListObjects,
    makeBucket: mockMakeBucket,
    putObject: mockPutObject,
  })),
}));

jest.mock('fs', () => ({
  __esModule: true,
  default: {
    createReadStream: jest.fn(() => 'STREAM'),
    promises: {
      stat: jest.fn().mockResolvedValue({ size: 123 }),
    },
  },
}));

describe('MinioService', () => {
  const config = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        MINIO_ENDPOINT: 'minio',
        MINIO_PORT: '9000',
        MINIO_USE_SSL: 'false',
        MINIO_BUCKET: 'agora-media',
        MEDIA_BASE_URL: 'http://cdn.test',
        MINIO_ACCESS_KEY: 'key',
        MINIO_SECRET_KEY: 'secret',
      };
      return values[key];
    }),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.TENANT_ID = 'tenant-a';
  });

  it('listBucketFiles devuelve vacio si el bucket no existe', async () => {
    mockBucketExists.mockResolvedValue(false);
    const service = new MinioService(config as unknown as ConfigService);

    await expect(service.listBucketFiles('stickers')).resolves.toEqual([]);
  });

  it('listBucketFiles arma urls publicas desde los objetos listados', async () => {
    mockBucketExists.mockResolvedValue(true);
    mockListObjects.mockImplementation(() => {
      const stream = new EventEmitter();
      setImmediate(() => {
        stream.emit('data', { name: 'a.webp' });
        stream.emit('data', { name: 'b.webp' });
        stream.emit('end');
      });
      return stream;
    });
    const service = new MinioService(config as unknown as ConfigService);

    await expect(service.listBucketFiles('stickers')).resolves.toEqual([
      { name: 'a.webp', url: 'http://cdn.test/stickers/a.webp' },
      { name: 'b.webp', url: 'http://cdn.test/stickers/b.webp' },
    ]);
  });

  it('uploadFileToBucket crea bucket faltante y sube con prefijo tenant', async () => {
    mockBucketExists.mockResolvedValue(false);
    mockMakeBucket.mockResolvedValue(undefined);
    mockPutObject.mockResolvedValue(undefined);
    const service = new MinioService(config as unknown as ConfigService);

    await expect(
      service.uploadFileToBucket(
        '/tmp/x.png',
        '/avatars/x.png',
        'image/png',
        'agora-media',
      ),
    ).resolves.toBe('http://cdn.test/agora-media/tenant-a/avatars/x.png');

    expect(mockMakeBucket).toHaveBeenCalledWith('agora-media', '');
    expect(mockPutObject).toHaveBeenCalledWith(
      'agora-media',
      'tenant-a/avatars/x.png',
      'STREAM',
      123,
      { 'Content-Type': 'image/png' },
    );
  });
});
