import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  ensureCanonicalExtension,
  removeFileQuietly,
  validateStoredMediaFile,
} from '../../media/media-security';
import {
  IMinioGateway,
  MINIO_GATEWAY,
} from '../../minio/interfaces/minio-gateway.interface';
import {
  IThreadGateway,
  THREAD_GATEWAY,
} from '../interfaces/thread-gateway.interface';
import {
  IMetaGraphApiGateway,
  META_GRAPH_GATEWAY,
  ThreadMessageMediaType,
} from '../interfaces/meta-graph-api-gateway.interface';
import { AudioConversionService } from './audio-conversion.service';
import { ImageCompressionService } from './image-compression.service';

@Injectable()
export class MediaSendService {
  constructor(
    @Inject(MINIO_GATEWAY) private readonly minio: IMinioGateway,
    private readonly audioConversion: AudioConversionService,
    private readonly imageCompression: ImageCompressionService,
    @Inject(THREAD_GATEWAY) private readonly thread: IThreadGateway,
    @Inject(META_GRAPH_GATEWAY)
    private readonly metaGraph: IMetaGraphApiGateway,
  ) {}

  async prepareMediaUpload(
    file: Express.Multer.File,
    sessionId: string,
  ): Promise<{
    url: string;
    mimeType: string;
    mediaType: ThreadMessageMediaType;
    fileName: string;
  }> {
    const threadIdentity = await this.thread.getThreadIdentity(sessionId);
    if (!threadIdentity)
      throw new NotFoundException(`session_not_found:${sessionId}`);

    const isInstagram = this.metaGraph.isInstagramThread(
      threadIdentity.objectType,
      threadIdentity.sourceChannel,
    );
    const detected = await validateStoredMediaFile(file, [
      'image',
      'audio',
      'video',
      'document',
    ]);
    const streamFamily =
      detected.family === 'audio' || detected.family === 'video'
        ? await this.audioConversion.detectStreamFamily(file.path)
        : null;
    const mediaType = (streamFamily ??
      detected.family) as ThreadMessageMediaType;
    await ensureCanonicalExtension(file, detected);

    const prepared = await this.prepareAndUpload(file, {
      isInstagram,
      isWhatsApp: threadIdentity.objectType.toUpperCase() === 'WHATSAPP',
      mediaType,
      mimeType: detected.mimeType,
    });
    return {
      url: prepared.url,
      mimeType: prepared.mimeType,
      mediaType,
      fileName: file.filename,
    };
  }

  private async prepareAndUpload(
    file: Express.Multer.File,
    input: {
      isInstagram: boolean;
      isWhatsApp: boolean;
      mediaType: ThreadMessageMediaType;
      mimeType: string;
    },
  ): Promise<{ url: string; mimeType: string }> {
    if (input.mediaType === 'image') {
      const compressed = await this.imageCompression.compressForMessaging({
        inputPath: file.path,
        inputName: file.filename,
        mimeType: input.mimeType,
      });
      const uploadPath = compressed?.outputPath ?? file.path;
      const uploadName = compressed?.outputName ?? file.filename;
      const uploadMimeType = compressed?.mimeType ?? input.mimeType;

      try {
        const url = await this.minio.uploadFile(
          uploadPath,
          uploadName,
          uploadMimeType,
        );
        void removeFileQuietly(uploadPath);
        if (!compressed) void removeFileQuietly(file.path);
        return { url, mimeType: uploadMimeType };
      } catch (error) {
        void removeFileQuietly(uploadPath);
        if (!compressed) void removeFileQuietly(file.path);
        throw error;
      }
    }

    if (input.isWhatsApp && input.mediaType === 'audio') {
      const converted = await this.audioConversion.convertToWhatsAppVoiceNote(
        file.path,
      );
      try {
        const url = await this.minio.uploadFile(
          converted.outputPath,
          converted.outputName,
          converted.mimeType,
        );
        void removeFileQuietly(converted.outputPath);
        return { url, mimeType: converted.mimeType };
      } catch (error) {
        void removeFileQuietly(converted.outputPath);
        throw error;
      }
    }

    if (!input.isInstagram || input.mediaType !== 'audio') {
      try {
        const url = await this.minio.uploadFile(
          file.path,
          file.filename,
          input.mimeType,
        );
        void removeFileQuietly(file.path);
        return { url, mimeType: input.mimeType };
      } catch (error) {
        void removeFileQuietly(file.path);
        throw error;
      }
    }

    const converted = await this.audioConversion.convertToM4a(file.path);
    try {
      const url = await this.minio.uploadFile(
        converted.outputPath,
        converted.outputName,
        converted.mimeType,
      );
      void removeFileQuietly(converted.outputPath);
      return { url, mimeType: converted.mimeType };
    } catch (error) {
      void removeFileQuietly(converted.outputPath);
      throw error;
    }
  }
}
