import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import util from 'util';
import { removeFileQuietly } from '../../media/media-security';

@Injectable()
export class AudioConversionService {
  private readonly logger = new Logger(AudioConversionService.name);
  private readonly execFilePromise = util.promisify(execFile);

  /** Converts an audio file to AAC/m4a for Instagram compatibility.
   *  Removes inputPath on success (consumed). Caller is responsible for removing outputPath after use. */
  async convertToM4a(inputPath: string): Promise<{
    outputPath: string;
    outputName: string;
    mimeType: 'audio/mp4';
  }> {
    const outputPath = inputPath.replace(/\.[^/.]+$/, '_ig.m4a');
    const outputName = path.basename(outputPath);

    try {
      await this.execFilePromise('ffmpeg', [
        '-i',
        inputPath,
        '-c:a',
        'aac',
        '-b:a',
        '64k',
        '-ar',
        '44100',
        '-ac',
        '1',
        outputPath,
        '-y',
      ]);
      const outputExists = await fs.promises
        .access(outputPath)
        .then(() => true)
        .catch(() => false);
      if (!outputExists)
        throw new InternalServerErrorException('ffmpeg_output_missing');
      void removeFileQuietly(inputPath);
      return { outputPath, outputName, mimeType: 'audio/mp4' };
    } catch (error: any) {
      void removeFileQuietly(inputPath);
      void removeFileQuietly(outputPath);
      this.logger.warn(
        `audio conversion failed for IG: ${error?.message ?? 'unknown_error'}`,
      );
      throw new BadRequestException(
        'No se pudo convertir el audio a formato compatible para Instagram (m4a).',
      );
    }
  }

  async convertToWhatsAppVoiceNote(inputPath: string): Promise<{
    outputPath: string;
    outputName: string;
    mimeType: 'audio/ogg; codecs=opus';
  }> {
    const outputPath = inputPath.replace(/\.[^/.]+$/, '_wa.ogg');
    const outputName = path.basename(outputPath);

    try {
      await this.execFilePromise('ffmpeg', [
        '-i',
        inputPath,
        '-c:a',
        'libopus',
        '-b:a',
        '32k',
        '-ar',
        '48000',
        '-ac',
        '1',
        '-vn',
        outputPath,
        '-y',
      ]);
      await fs.promises.access(outputPath);
      void removeFileQuietly(inputPath);
      return { outputPath, outputName, mimeType: 'audio/ogg; codecs=opus' };
    } catch (error: any) {
      void removeFileQuietly(inputPath);
      void removeFileQuietly(outputPath);
      this.logger.warn(
        `audio conversion failed for WhatsApp: ${error?.message ?? 'unknown_error'}`,
      );
      throw new BadRequestException(
        'No se pudo convertir el audio a OGG/Opus para WhatsApp.',
      );
    }
  }

  async detectStreamFamily(
    inputPath: string,
  ): Promise<'audio' | 'video' | null> {
    try {
      const { stdout } = await this.execFilePromise(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'stream=codec_type',
          '-of',
          'json',
          inputPath,
        ],
        { timeout: 5_000, maxBuffer: 64 * 1024 },
      );
      const streams = JSON.parse(String(stdout)).streams as Array<{
        codec_type?: string;
      }>;
      const types = streams.map((stream) => stream.codec_type);
      if (types.includes('video')) return 'video';
      if (types.includes('audio')) return 'audio';
      return null;
    } catch {
      this.logger.warn('ffprobe stream classification failed');
      return null;
    }
  }
}
