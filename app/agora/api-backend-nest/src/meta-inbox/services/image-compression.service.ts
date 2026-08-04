import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import util from 'util';
import { removeFileQuietly } from '../../media/media-security';

type ImageCompressionInput = {
  inputPath: string;
  inputName: string;
  mimeType: string;
};

type ImageCompressionResult = {
  outputPath: string;
  outputName: string;
  mimeType: 'image/jpeg';
};

const DEFAULT_MAX_DIMENSION = 1600;
const DEFAULT_JPEG_QUALITY = 4;

@Injectable()
export class ImageCompressionService {
  private readonly logger = new Logger(ImageCompressionService.name);
  private readonly execFilePromise = util.promisify(execFile);
  private readonly maxDimension: number;
  private readonly jpegQuality: number;

  constructor(private readonly config: ConfigService) {
    this.maxDimension = Number(
      this.config.get<string>('MEDIA_IMAGE_MAX_DIMENSION') ||
        DEFAULT_MAX_DIMENSION,
    );
    this.jpegQuality = Number(
      this.config.get<string>('MEDIA_IMAGE_JPEG_QUALITY') ||
        DEFAULT_JPEG_QUALITY,
    );
  }

  async compressForMessaging(
    input: ImageCompressionInput,
  ): Promise<ImageCompressionResult | null> {
    if (!this.shouldCompress(input.mimeType)) return null;

    const outputPath = input.inputPath.replace(/\.[^/.]+$/, '_wa.jpg');
    const outputName = `${path.basename(input.inputName, path.extname(input.inputName))}_wa.jpg`;

    try {
      await this.execFilePromise('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        input.inputPath,
        '-vf',
        `scale=${this.maxDimension}:${this.maxDimension}:force_original_aspect_ratio=decrease,format=yuv420p`,
        '-frames:v',
        '1',
        '-q:v',
        String(this.jpegQuality),
        outputPath,
      ]);

      const outputExists = await fs.promises
        .access(outputPath)
        .then(() => true)
        .catch(() => false);
      if (!outputExists) {
        throw new InternalServerErrorException('ffmpeg_output_missing');
      }

      const originalSize = (await fs.promises.stat(input.inputPath)).size;
      const compressedSize = (await fs.promises.stat(outputPath)).size;
      if (compressedSize >= originalSize) {
        void removeFileQuietly(outputPath);
        return null;
      }

      void removeFileQuietly(input.inputPath);
      return {
        outputPath,
        outputName,
        mimeType: 'image/jpeg',
      };
    } catch (error: any) {
      void removeFileQuietly(outputPath);
      this.logger.warn(
        `image compression failed: ${error?.message ?? 'unknown_error'}`,
      );
      throw new BadRequestException(
        'No se pudo optimizar la imagen para envio.',
      );
    }
  }

  private shouldCompress(mimeType: string): boolean {
    return ['image/jpeg', 'image/png', 'image/webp'].includes(
      String(mimeType || '').toLowerCase(),
    );
  }
}
