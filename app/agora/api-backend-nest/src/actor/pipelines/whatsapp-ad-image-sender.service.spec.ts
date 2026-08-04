import { IncomingLeadRepository } from './repositories/incoming-lead.repository';
import { WhatsappAdImageSyncGateway } from './whatsapp-ad-image-sender.service';
import { IMinioGateway } from '../../minio/interfaces/minio-gateway.interface';

describe('WhatsappAdImageSyncGateway', () => {
  const uploadFile = jest.fn();
  const minio = {
    uploadFile,
  } as unknown as IMinioGateway;
  const leads = {
    findLatestWhatsappAdImageUrls: jest.fn(),
    replaceWhatsappAdImageUrls: jest.fn(),
  } as unknown as IncomingLeadRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.MEDIA_BASE_URL = 'https://media.example';
  });

  afterAll(() => {
    delete process.env.MEDIA_BASE_URL;
  });

  it('sube la imagen original a MinIO y reescribe la URL durable', async () => {
    const gateway = new WhatsappAdImageSyncGateway(leads, minio);
    leads.findLatestWhatsappAdImageUrls = jest.fn().mockResolvedValue({
      originalImageUrl: null,
      thumbnailUrl: null,
    });
    leads.replaceWhatsappAdImageUrls = jest.fn().mockResolvedValue(undefined);
    uploadFile.mockResolvedValue(
      'https://media.example/agora-media/tenant-a/ads/whatsapp/wa-ad-1-original-aaa.jpg',
    );

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      headers: { get: () => 'image/jpeg' },
      arrayBuffer: async () => Uint8Array.from([1, 2, 3]).buffer,
    } as unknown as Response);

    await gateway.syncImages({
      sourceId: 'wa-ad-1',
      originalImageUrl: 'https://cdn.facebook.example/original.jpg',
      thumbnailUrl: null,
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://cdn.facebook.example/original.jpg',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(uploadFile).toHaveBeenCalledTimes(1);
    expect(leads.replaceWhatsappAdImageUrls).toHaveBeenCalledWith(
      'wa-ad-1',
      expect.objectContaining({
        originalImageUrl: expect.stringContaining(
          '/ads/whatsapp/wa-ad-1-original-',
        ),
      }),
    );

    fetchSpy.mockRestore();
  });

  it('reutiliza una sola subida cuando original y thumbnail comparten la misma URL externa', async () => {
    const gateway = new WhatsappAdImageSyncGateway(leads, minio);
    leads.findLatestWhatsappAdImageUrls = jest.fn().mockResolvedValue({
      originalImageUrl: null,
      thumbnailUrl: null,
    });
    leads.replaceWhatsappAdImageUrls = jest.fn().mockResolvedValue(undefined);
    uploadFile.mockResolvedValue(
      'https://media.example/agora-media/tenant-a/ads/whatsapp/wa-ad-2-original-bbb.jpg',
    );

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      headers: { get: () => 'image/jpeg' },
      arrayBuffer: async () => Uint8Array.from([1, 2, 3]).buffer,
    } as unknown as Response);

    await gateway.syncImages({
      sourceId: 'wa-ad-2',
      originalImageUrl: 'https://cdn.facebook.example/shared.jpg',
      thumbnailUrl: 'https://cdn.facebook.example/shared.jpg',
    });

    expect(uploadFile).toHaveBeenCalledTimes(1);
    expect(leads.replaceWhatsappAdImageUrls).toHaveBeenCalledWith('wa-ad-2', {
      originalImageUrl: expect.stringContaining(
        '/ads/whatsapp/wa-ad-2-original-',
      ),
      thumbnailUrl: expect.stringContaining('/ads/whatsapp/wa-ad-2-original-'),
    });

    fetchSpy.mockRestore();
  });

  it('no sube ni reescribe si ya existe URL durable gestionada', async () => {
    const gateway = new WhatsappAdImageSyncGateway(leads, minio);
    leads.findLatestWhatsappAdImageUrls = jest.fn().mockResolvedValue({
      originalImageUrl:
        'https://media.example/agora-media/tenant-a/ads/whatsapp/existing.jpg',
      thumbnailUrl: null,
    });
    leads.replaceWhatsappAdImageUrls = jest.fn().mockResolvedValue(undefined);

    await gateway.syncImages({
      sourceId: 'wa-ad-3',
      originalImageUrl: null,
      thumbnailUrl: null,
    });

    expect(uploadFile).not.toHaveBeenCalled();
    expect(leads.replaceWhatsappAdImageUrls).toHaveBeenCalledWith('wa-ad-3', {
      originalImageUrl:
        'https://media.example/agora-media/tenant-a/ads/whatsapp/existing.jpg',
      thumbnailUrl: null,
    });
  });
});
