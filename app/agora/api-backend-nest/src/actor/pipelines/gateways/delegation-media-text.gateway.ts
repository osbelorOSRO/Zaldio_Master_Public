import { Injectable } from '@nestjs/common';
import axios from 'axios';

export type DelegationMediaDownload = {
  readonly buffer: Buffer;
  readonly contentType: string;
};

@Injectable()
export class DelegationMediaTextGateway {
  async downloadMedia(input: {
    readonly mediaUrl: string;
    readonly timeoutMs: number;
  }): Promise<DelegationMediaDownload> {
    const response = await axios.get<ArrayBuffer>(input.mediaUrl, {
      responseType: 'arraybuffer',
      timeout: input.timeoutMs,
    });
    return {
      buffer: Buffer.from(response.data),
      contentType: String(
        response.headers['content-type'] || 'application/octet-stream',
      ),
    };
  }

  async postMultipart(input: {
    readonly url: string;
    readonly form: FormData;
    readonly timeoutMs: number;
  }): Promise<string> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), input.timeoutMs);
    try {
      const response = await fetch(input.url, {
        method: 'POST',
        body: input.form,
        signal: controller.signal,
      });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(
          `media_text_http_${response.status}:${text.slice(0, 200)}`,
        );
      }
      return text;
    } finally {
      clearTimeout(timeout);
    }
  }
}
