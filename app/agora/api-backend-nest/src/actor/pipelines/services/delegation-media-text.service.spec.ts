import { DelegationMediaTextService } from './delegation-media-text.service';

const mockConfig = {
  get: jest.fn(),
};

const mockGateway = {
  downloadMedia: jest.fn(),
  postMultipart: jest.fn(),
};

function buildService(): DelegationMediaTextService {
  return new DelegationMediaTextService(mockConfig as any, mockGateway as any);
}

describe('DelegationMediaTextService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConfig.get.mockImplementation((key: string) => {
      if (key === 'WHISPER_TRANSCRIPTION_URL') {
        return 'http://whisper-api:9000/asr';
      }
      if (key === 'MEDIA_TEXT_EXTRACTION_TIMEOUT_MS') return '30000';
      return undefined;
    });
    mockGateway.downloadMedia.mockResolvedValue({
      buffer: Buffer.from('audio-content'),
      contentType: 'audio/ogg; codecs=opus',
    });
  });

  it('envia las opciones de Whisper en query y conserva solo el audio en multipart', async () => {
    mockGateway.postMultipart.mockResolvedValue(
      JSON.stringify({ text: 'quiero una oferta de portabilidad' }),
    );
    const service = buildService();

    const result = await service.extractText({
      mediaType: 'audio',
      mediaUrl: 'https://media.example.com/audio',
      externalEventId: 'evt-audio-1',
    });

    expect(result).toEqual({
      ok: true,
      text: 'quiero una oferta de portabilidad',
      provider: 'whisper',
      mediaType: 'audio',
    });
    expect(mockGateway.postMultipart).toHaveBeenCalledTimes(1);
    const request = mockGateway.postMultipart.mock.calls[0][0] as {
      url: string;
      form: FormData;
      timeoutMs: number;
    };
    expect(request.url).toBe(
      'http://whisper-api:9000/asr?encode=true&task=transcribe&language=es&output=json',
    );
    expect(request.timeoutMs).toBe(30000);
    expect(request.form.get('task')).toBeNull();
    expect(request.form.get('language')).toBeNull();
    expect(request.form.get('output')).toBeNull();
    const uploadedFile = request.form.get('audio_file');
    expect(uploadedFile).toBeInstanceOf(File);
    expect((uploadedFile as File).name).toMatch(/^audio-\d+\.ogg$/);
  });

  it('acepta texto plano para mantener compatibilidad con respuestas no JSON', async () => {
    mockGateway.postMultipart.mockResolvedValue('quiero contratar un plan');
    const service = buildService();

    const result = await service.extractText({
      mediaType: 'audio',
      mediaUrl: 'https://media.example.com/audio.ogg',
      externalEventId: 'evt-audio-2',
    });

    expect(result).toEqual({
      ok: true,
      text: 'quiero contratar un plan',
      provider: 'whisper',
      mediaType: 'audio',
    });
  });

  it('rechaza una respuesta JSON sin transcripcion', async () => {
    mockGateway.postMultipart.mockResolvedValue(JSON.stringify({ text: '' }));
    const service = buildService();

    const result = await service.extractText({
      mediaType: 'audio',
      mediaUrl: 'https://media.example.com/audio.ogg',
      externalEventId: 'evt-audio-3',
    });

    expect(result).toEqual({
      ok: false,
      reason: 'empty_extracted_text',
      mediaType: 'audio',
    });
  });

  it('usa el endpoint de Tesseract y extrae stdout desde data', async () => {
    mockConfig.get.mockImplementation((key: string) => {
      if (key === 'TESSERACT_OCR_URL') {
        return 'http://tesseract-api:8884';
      }
      if (key === 'MEDIA_TEXT_EXTRACTION_TIMEOUT_MS') return '30000';
      return undefined;
    });
    mockGateway.downloadMedia.mockResolvedValue({
      buffer: Buffer.from('image-content'),
      contentType: 'image/png',
    });
    mockGateway.postMultipart.mockResolvedValue(
      JSON.stringify({
        data: {
          stdout: 'Oferta fibra 600 Mbps\n',
          stderr: '',
          exitCode: 0,
        },
      }),
    );
    const service = buildService();

    const result = await service.extractText({
      mediaType: 'image',
      mediaUrl: 'https://media.example.com/offer.png',
      externalEventId: 'evt-image-1',
    });

    expect(result).toEqual({
      ok: true,
      text: 'Oferta fibra 600 Mbps',
      provider: 'tesseract',
      mediaType: 'image',
    });
    expect(mockGateway.postMultipart).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'http://tesseract-api:8884/tesseract',
      }),
    );
  });

  it('clasifica un timeout del extractor como fallo tecnico reintentable', async () => {
    mockGateway.postMultipart.mockRejectedValue(
      new Error('The operation was aborted'),
    );
    const service = buildService();

    const result = await service.extractText({
      mediaType: 'audio',
      mediaUrl: 'https://media.example.com/audio.ogg',
      externalEventId: 'evt-audio-timeout',
    });

    expect(result).toEqual({
      ok: false,
      reason: 'extraction_failed',
      mediaType: 'audio',
    });
  });
});
