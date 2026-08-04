import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DelegationMediaDownload,
  DelegationMediaTextGateway,
} from '../gateways/delegation-media-text.gateway';

type DelegationMediaType = 'audio' | 'image' | 'video' | 'document' | 'sticker';

export type DelegationMediaTextResult =
  | {
      readonly ok: true;
      readonly text: string;
      readonly provider: 'whisper' | 'tesseract';
      readonly mediaType: DelegationMediaType;
    }
  | {
      readonly ok: false;
      readonly reason:
        | 'unsupported_media_type'
        | 'missing_media_url'
        | 'empty_extracted_text'
        | 'extraction_failed';
      readonly mediaType: DelegationMediaType | null;
    };

@Injectable()
export class DelegationMediaTextService {
  private readonly logger = new Logger(DelegationMediaTextService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly gateway: DelegationMediaTextGateway,
  ) {}

  async extractText(input: {
    readonly mediaType: string;
    readonly mediaUrl: string;
    readonly externalEventId: string;
  }): Promise<DelegationMediaTextResult> {
    const mediaType = this.normalizeMediaType(input.mediaType);
    if (!mediaType || mediaType === 'sticker') {
      return { ok: false, reason: 'unsupported_media_type', mediaType };
    }
    if (!input.mediaUrl.trim()) {
      return { ok: false, reason: 'missing_media_url', mediaType };
    }

    try {
      const media = await this.gateway.downloadMedia({
        mediaUrl: input.mediaUrl,
        timeoutMs: this.timeoutMs(),
      });
      if (mediaType === 'audio' || mediaType === 'video') {
        return await this.transcribeWithWhisper(
          media,
          mediaType,
          input.externalEventId,
        );
      }
      return await this.extractWithTesseract(media, mediaType);
    } catch (error) {
      this.logger.warn(
        `media_text_extraction_failed externalEventId=${input.externalEventId} mediaType=${mediaType} error=${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return { ok: false, reason: 'extraction_failed', mediaType };
    }
  }

  private async transcribeWithWhisper(
    media: DelegationMediaDownload,
    mediaType: DelegationMediaType,
    externalEventId: string,
  ): Promise<DelegationMediaTextResult> {
    const configuredUrl =
      this.config.get<string>('WHISPER_TRANSCRIPTION_URL') ||
      'http://whisper-api:9000/asr';
    const url = new URL(configuredUrl);
    url.searchParams.set('encode', 'true');
    url.searchParams.set('task', 'transcribe');
    url.searchParams.set('language', 'es');
    url.searchParams.set('output', 'json');
    const form = new FormData();
    form.append(
      'audio_file',
      this.toBlob(media),
      `audio-${Date.now()}.${this.audioExtension(media.contentType)}`,
    );

    const raw = await this.gateway.postMultipart({
      url: url.toString(),
      form,
      timeoutMs: this.timeoutMs(),
    });
    const parsed = this.parseJsonLike(raw);
    const text = this.cleanText(
      String(parsed?.['text'] ?? (parsed ? '' : raw)),
    );
    if (!text) {
      this.logger.warn(
        `media_text_empty_response externalEventId=${externalEventId} provider=whisper responseLength=${raw.length} parsedKeys=${
          parsed ? Object.keys(parsed).join(',') : 'plain_text'
        }`,
      );
      return { ok: false, reason: 'empty_extracted_text', mediaType };
    }
    return { ok: true, text, provider: 'whisper', mediaType };
  }

  private async extractWithTesseract(
    media: DelegationMediaDownload,
    mediaType: DelegationMediaType,
  ): Promise<DelegationMediaTextResult> {
    const configuredUrl =
      this.config.get<string>('TESSERACT_OCR_URL') ||
      'http://tesseract-api:8884';
    const url = new URL(configuredUrl);
    if (url.pathname === '/' || url.pathname === '') {
      url.pathname = '/tesseract';
    }
    const form = new FormData();
    form.append('file', this.toBlob(media), `image-${Date.now()}`);
    form.append('options', JSON.stringify({ languages: ['spa'] }));

    const raw = await this.gateway.postMultipart({
      url: url.toString(),
      form,
      timeoutMs: this.timeoutMs(),
    });
    const parsed = this.parseJsonLike(raw);
    const data = this.asRecord(parsed?.['data']);
    const stdout =
      data?.['stdout'] ?? parsed?.['stdout'] ?? parsed?.['text'] ?? raw;
    const text = this.cleanText(String(stdout || '').replace(/\f/g, ''));
    if (!text) return { ok: false, reason: 'empty_extracted_text', mediaType };
    return { ok: true, text, provider: 'tesseract', mediaType };
  }

  private toBlob(media: DelegationMediaDownload): Blob {
    const arrayBuffer = media.buffer.buffer.slice(
      media.buffer.byteOffset,
      media.buffer.byteOffset + media.buffer.byteLength,
    ) as ArrayBuffer;
    return new Blob([arrayBuffer], { type: media.contentType });
  }

  private parseJsonLike(raw: string): Record<string, unknown> | null {
    const cleaned = raw
      .replace(/^\s*```json/i, '')
      .replace(/^\s*```/, '')
      .replace(/```\s*$/i, '')
      .trim();
    try {
      return JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  private asRecord(value: unknown): Record<string, unknown> | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    return value as Record<string, unknown>;
  }

  private cleanText(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
  }

  private audioExtension(contentType: string): string {
    const normalized = contentType.split(';', 1)[0].trim().toLowerCase();
    const extensionByType: Record<string, string> = {
      'audio/aac': 'aac',
      'audio/m4a': 'm4a',
      'audio/mp4': 'm4a',
      'audio/mpeg': 'mp3',
      'audio/ogg': 'ogg',
      'audio/opus': 'opus',
      'audio/wav': 'wav',
      'audio/webm': 'webm',
      'video/mp4': 'mp4',
      'video/webm': 'webm',
    };
    return extensionByType[normalized] ?? 'bin';
  }

  private normalizeMediaType(mediaType: string): DelegationMediaType | null {
    const normalized = mediaType.trim().toLowerCase();
    if (normalized === 'audio') return 'audio';
    if (normalized === 'image' || normalized === 'imagen') return 'image';
    if (normalized === 'video') return 'video';
    if (
      normalized === 'document' ||
      normalized === 'documento' ||
      normalized === 'file'
    )
      return 'document';
    if (normalized === 'sticker') return 'sticker';
    return null;
  }

  private timeoutMs(): number {
    const configured = Number(
      this.config.get<string>('MEDIA_TEXT_EXTRACTION_TIMEOUT_MS') || '30000',
    );
    return Number.isFinite(configured) && configured >= 1000
      ? configured
      : 30000;
  }
}
