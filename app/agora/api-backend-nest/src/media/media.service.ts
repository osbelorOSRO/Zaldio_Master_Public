import {
  BadRequestException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import fs from 'fs';
import path from 'path';
import util from 'util';
import { execFile } from 'child_process';
import {
  ensureCanonicalExtension,
  familiesForTipo,
  removeFileQuietly,
  validateStoredMediaFile,
} from './media-security';
import {
  IMinioGateway,
  MINIO_GATEWAY,
} from '../minio/interfaces/minio-gateway.interface';
import { MediaGalleryRepository } from './repositories/media-gallery.repository';

const execFilePromise = util.promisify(execFile);
const OFERTAS_BUCKET = 'ofertas';
const TIPOS_MEDIA_VALIDOS = new Set(['imagen', 'audio', 'video', 'documento']);

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    @Inject(MINIO_GATEWAY) private readonly minio: IMinioGateway,
    private readonly gallery: MediaGalleryRepository,
  ) {}

  async procesarArchivo(
    archivo: Express.Multer.File,
    actorId: string,
    tipo: string,
  ) {
    if (!archivo) throw new BadRequestException('Archivo no recibido');
    if (!actorId || actorId.length > 255)
      throw new BadRequestException('actorId requerido');
    if (!tipo || !TIPOS_MEDIA_VALIDOS.has(tipo))
      throw new BadRequestException('tipo invalido');

    const detected = await validateStoredMediaFile(
      archivo,
      familiesForTipo(tipo),
    );
    await ensureCanonicalExtension(archivo, detected);

    const url = await this.minio.uploadFile(
      archivo.path,
      archivo.filename,
      detected.mimeType,
    );
    void removeFileQuietly(archivo.path);

    return {
      mensaje: 'Archivo guardado correctamente',
      url,
      nombre_original: archivo.originalname,
      mimeType: detected.mimeType,
      actorId,
      tipo,
    };
  }

  async procesarTts(archivo: Express.Multer.File) {
    const detected = await validateStoredMediaFile(archivo, ['audio', 'video']);
    await ensureCanonicalExtension(archivo, detected);

    const rutaOriginal = archivo.path;
    const rutaOgg = rutaOriginal.replace(path.extname(rutaOriginal), '_wa.ogg');
    const nombreFinal = path.basename(rutaOgg);

    try {
      await execFilePromise('ffmpeg', [
        '-i',
        rutaOriginal,
        '-c:a',
        'libopus',
        '-b:a',
        '32k',
        '-ar',
        '48000',
        '-ac',
        '1',
        '-vn',
        rutaOgg,
        '-y',
      ]);

      const rutaOggExiste = await fs.promises
        .access(rutaOgg)
        .then(() => true)
        .catch(() => false);
      if (!rutaOggExiste) {
        throw new InternalServerErrorException(
          'Error convirtiendo audio a formato WhatsApp',
        );
      }
    } catch (error) {
      void removeFileQuietly(rutaOriginal);
      void removeFileQuietly(rutaOgg);
      throw error;
    }

    void removeFileQuietly(rutaOriginal);

    const url = await this.minio.uploadFile(rutaOgg, nombreFinal, 'audio/ogg');
    void removeFileQuietly(rutaOgg);

    return { mensaje: 'TTS convertido correctamente', url };
  }

  // ── Galería de imágenes de ofertas ────────────────────────────────────────

  listarGaleria() {
    return this.gallery.listActive();
  }

  async subirGaleria(archivos: Express.Multer.File[]) {
    const resultados: Record<string, unknown>[] = [];

    for (const archivo of archivos) {
      try {
        const detected = await validateStoredMediaFile(archivo, ['image']);
        await ensureCanonicalExtension(archivo, detected);

        const url = await this.minio.uploadFileToBucket(
          archivo.path,
          archivo.filename,
          detected.mimeType,
          OFERTAS_BUCKET,
        );
        void removeFileQuietly(archivo.path);

        const row = await this.gallery.insert({
          nombre: archivo.originalname,
          url,
          bucket: OFERTAS_BUCKET,
          mimeType: detected.mimeType,
          sizeBytes: archivo.size,
        });
        resultados.push(row);
      } catch (e: unknown) {
        this.logger.error(
          `Error subiendo imagen ${archivo.originalname}: ${e instanceof Error ? e.message : String(e)}`,
        );
        void removeFileQuietly(archivo.path);
      }
    }

    return resultados;
  }

  async eliminarGaleria(id: number) {
    const rows = await this.gallery.findActiveById(id);
    if (!rows[0]) throw new NotFoundException(`Imagen ${id} no encontrada`);

    await this.gallery.softDelete(id);
    return { id, deleted: true };
  }
}
