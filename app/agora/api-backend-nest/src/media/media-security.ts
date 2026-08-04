import { BadRequestException } from '@nestjs/common';
import { diskStorage } from 'multer';
import type { Options as MulterOptions } from 'multer';
import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';

export type MediaFamily = 'image' | 'audio' | 'video' | 'document';

export type DetectedMedia = {
  family: MediaFamily;
  mimeType: string;
  extension: string;
};

export const MAX_MEDIA_UPLOAD_BYTES = Number(
  process.env.MAX_MEDIA_UPLOAD_BYTES || 50 * 1024 * 1024,
);

const UPLOAD_DIR = '/tmp/agora-uploads';
// nestjs-doctor-ignore-next-line performance/no-sync-io -- setup de una sola vez a nivel de módulo, antes de que Nest empiece a aceptar requests; debe completarse antes de que multer's diskStorage pueda escribir en UPLOAD_DIR
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const FAMILY_MAX_BYTES: Record<MediaFamily, number> = {
  image: Number(process.env.MAX_IMAGE_UPLOAD_BYTES || 10 * 1024 * 1024),
  audio: Number(process.env.MAX_AUDIO_UPLOAD_BYTES || 25 * 1024 * 1024),
  video: Number(process.env.MAX_VIDEO_UPLOAD_BYTES || 50 * 1024 * 1024),
  document: Number(process.env.MAX_DOCUMENT_UPLOAD_BYTES || 10 * 1024 * 1024),
};

const ALLOWED_CLIENT_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.ogg',
  '.mp3',
  '.wav',
  '.m4a',
  '.mp4',
  '.webm',
  '.pdf',
]);

const BLOCKED_CLIENT_MIME_PREFIXES = ['text/html', 'image/svg+xml'];

const BLOCKED_CLIENT_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.svg',
  '.js',
  '.mjs',
  '.css',
  '.xml',
  '.xhtml',
]);

export const secureMediaStorage = diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) => {
    const ext = sanitizeExtension(path.extname(file.originalname));
    cb(null, `${randomUUID()}${ext || '.bin'}`);
  },
});

export const secureMediaMulterOptions: MulterOptions = {
  storage: secureMediaStorage,
  limits: {
    fileSize: MAX_MEDIA_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = sanitizeExtension(path.extname(file.originalname));
    const mimeType = String(file.mimetype || '').toLowerCase();

    if (
      !ext ||
      BLOCKED_CLIENT_EXTENSIONS.has(ext) ||
      BLOCKED_CLIENT_MIME_PREFIXES.includes(mimeType) ||
      !ALLOWED_CLIENT_EXTENSIONS.has(ext)
    ) {
      cb(null, false);
      return;
    }

    cb(null, true);
  },
};

// Multer para galería de ofertas: solo imágenes, hasta 10 archivos
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);

export const galeriaOfertasMulterOptions: MulterOptions = {
  storage: secureMediaStorage,
  limits: {
    fileSize: FAMILY_MAX_BYTES.image,
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    const ext = sanitizeExtension(path.extname(file.originalname));
    const mimeType = String(file.mimetype || '').toLowerCase();

    if (
      !ext ||
      BLOCKED_CLIENT_EXTENSIONS.has(ext) ||
      BLOCKED_CLIENT_MIME_PREFIXES.includes(mimeType) ||
      !IMAGE_EXTENSIONS.has(ext)
    ) {
      cb(null, false);
      return;
    }

    cb(null, true);
  },
};

export async function validateStoredMediaFile(
  file: Express.Multer.File,
  allowedFamilies: MediaFamily[],
): Promise<DetectedMedia> {
  if (!file?.path) {
    throw new BadRequestException('Archivo no recibido');
  }

  const stat = await fs.promises.stat(file.path);

  if (!stat.size) {
    await removeFileQuietly(file.path);
    throw new BadRequestException('Archivo vacio');
  }

  if (stat.size > MAX_MEDIA_UPLOAD_BYTES) {
    await removeFileQuietly(file.path);
    throw new BadRequestException('Archivo excede el tamano maximo permitido');
  }

  const fd = fs.openSync(file.path, 'r');
  const header = Buffer.alloc(Math.min(4100, stat.size));
  fs.readSync(fd, header, 0, header.length, 0);
  fs.closeSync(fd);

  const detected = detectMedia(header);

  if (!detected || !allowedFamilies.includes(detected.family)) {
    await removeFileQuietly(file.path);
    throw new BadRequestException(
      'Tipo de archivo no permitido o no verificable',
    );
  }

  if (stat.size > FAMILY_MAX_BYTES[detected.family]) {
    await removeFileQuietly(file.path);
    throw new BadRequestException(
      'Archivo excede el tamano maximo permitido para su tipo',
    );
  }

  return detected;
}

export async function ensureCanonicalExtension(
  file: Express.Multer.File,
  detected: DetectedMedia,
): Promise<Express.Multer.File> {
  const currentExt = path.extname(file.filename).toLowerCase();
  const canonicalExt = `.${detected.extension}`;

  if (currentExt === canonicalExt) return file;

  const nextFilename = `${path.basename(file.filename, currentExt)}${canonicalExt}`;
  const nextPath = path.join(path.dirname(file.path), nextFilename);

  const nextPathExists = await fs.promises
    .access(nextPath)
    .then(() => true)
    .catch(() => false);

  if (nextPathExists) {
    await removeFileQuietly(file.path);
    throw new BadRequestException(
      'No se pudo almacenar el archivo con nombre seguro',
    );
  }

  await fs.promises.rename(file.path, nextPath);

  file.filename = nextFilename;
  file.path = nextPath;

  return file;
}

export function familiesForTipo(tipo: string): MediaFamily[] {
  const normalized = String(tipo || '')
    .trim()
    .toLowerCase();

  if (['imagen', 'image'].includes(normalized)) return ['image'];
  if (['audio'].includes(normalized)) return ['audio'];
  if (['video'].includes(normalized)) return ['video'];

  if (['documento', 'document', 'file'].includes(normalized)) {
    return ['document'];
  }

  return ['image', 'audio', 'video', 'document'];
}

export function assertTrustedMediaUrl(rawUrl: string): string {
  const normalized = String(rawUrl || '').trim();

  if (!normalized) {
    throw new BadRequestException('mediaUrl requerido');
  }

  let parsed: URL;

  try {
    parsed = new URL(normalized);
  } catch {
    throw new BadRequestException('mediaUrl invalido');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new BadRequestException('mediaUrl debe usar http o https');
  }

  if (!isSafeUploadsPath(parsed.pathname)) {
    throw new BadRequestException(
      'mediaUrl debe apuntar a una ruta de media valida',
    );
  }

  const allowedHosts = trustedMediaHosts();

  if (!allowedHosts.has(parsed.host)) {
    throw new BadRequestException('mediaUrl no pertenece a un host confiable');
  }

  return parsed.toString();
}

export function isSafeUploadsPath(pathname: string): boolean {
  const normalized = String(pathname || '');

  if (normalized.includes('\\') || /%2f|%5c/i.test(normalized)) {
    return false;
  }

  // Acepta /uploads/<uuid>.<ext> (legacy disco local) y /agora-media/<uuid>.<ext> (MinIO)
  let prefix: string;

  if (normalized.startsWith('/uploads/')) {
    prefix = '/uploads/';
  } else if (normalized.startsWith('/agora-media/')) {
    prefix = '/agora-media/';
  } else {
    return false;
  }

  const relative = normalized.slice(prefix.length);

  if (!relative) return false;

  const parts = relative.split('/').filter(Boolean);

  if (parts.length < 1 || parts.length > 2) {
    return false;
  }

  let decodedParts: string[];

  try {
    decodedParts = parts.map((part) => decodeURIComponent(part));
  } catch {
    return false;
  }

  if (
    decodedParts.some(
      (part, index) =>
        part !== parts[index] || part.includes('..') || part.startsWith('.'),
    )
  ) {
    return false;
  }

  const filename = decodedParts[decodedParts.length - 1];
  const tenantPath = decodedParts.length === 2 ? decodedParts[0] : null;

  if (tenantPath && !/^[a-z0-9]+(-[a-z0-9]+)*$/i.test(tenantPath)) {
    return false;
  }

  return /^[a-f0-9-]{36}(?:_(?:wa|ig))?\.(?:jpg|png|gif|webp|ogg|mp3|wav|m4a|mp4|webm|pdf)$/i.test(
    filename,
  );
}

export async function removeFileQuietly(filePath: string): Promise<void> {
  try {
    if (filePath) {
      await fs.promises.unlink(filePath);
    }
  } catch {
    // Best effort cleanup.
  }
}

function trustedMediaHosts(): Set<string> {
  const hosts = new Set<string>();

  const rawValues = [
    process.env.MEDIA_BASE_URL,
    process.env.API_PUBLIC_URL,
    process.env.TRUSTED_MEDIA_URL_HOSTS,
  ]
    .filter(Boolean)
    .flatMap((value) => String(value).split(','))
    .map((value) => value.trim())
    .filter(Boolean);

  for (const value of rawValues) {
    try {
      hosts.add(new URL(value).host);
    } catch {
      hosts.add(value.replace(/^https?:\/\//, '').replace(/\/.*$/, ''));
    }
  }

  return hosts;
}

function detectMedia(header: Buffer): DetectedMedia | null {
  if (
    header.length >= 4 &&
    header[0] === 0xff &&
    header[1] === 0xd8 &&
    header[2] === 0xff
  ) {
    return {
      family: 'image',
      mimeType: 'image/jpeg',
      extension: 'jpg',
    };
  }

  if (matchesAscii(header, 1, 'PNG')) {
    return {
      family: 'image',
      mimeType: 'image/png',
      extension: 'png',
    };
  }

  if (matchesAscii(header, 0, 'GIF87a') || matchesAscii(header, 0, 'GIF89a')) {
    return {
      family: 'image',
      mimeType: 'image/gif',
      extension: 'gif',
    };
  }

  if (matchesAscii(header, 0, 'RIFF') && matchesAscii(header, 8, 'WEBP')) {
    return {
      family: 'image',
      mimeType: 'image/webp',
      extension: 'webp',
    };
  }

  if (matchesAscii(header, 0, '%PDF-')) {
    return {
      family: 'document',
      mimeType: 'application/pdf',
      extension: 'pdf',
    };
  }

  if (matchesAscii(header, 0, 'OggS')) {
    return {
      family: 'audio',
      mimeType: 'audio/ogg',
      extension: 'ogg',
    };
  }

  if (matchesAscii(header, 0, 'ID3') || isMp3Frame(header)) {
    return {
      family: 'audio',
      mimeType: 'audio/mpeg',
      extension: 'mp3',
    };
  }

  if (matchesAscii(header, 0, 'RIFF') && matchesAscii(header, 8, 'WAVE')) {
    return {
      family: 'audio',
      mimeType: 'audio/wav',
      extension: 'wav',
    };
  }

  const mp4Like = detectMp4Like(header);

  if (mp4Like) {
    return mp4Like;
  }

  if (
    header.length >= 4 &&
    header[0] === 0x1a &&
    header[1] === 0x45 &&
    header[2] === 0xdf &&
    header[3] === 0xa3
  ) {
    return {
      family: 'video',
      mimeType: 'video/webm',
      extension: 'webm',
    };
  }

  return null;
}

function sanitizeExtension(ext: string): string {
  const normalized = String(ext || '').toLowerCase();

  if (/^\.[a-z0-9]{1,8}$/.test(normalized)) {
    return normalized;
  }

  return '';
}

function matchesAscii(buffer: Buffer, offset: number, value: string): boolean {
  return (
    buffer.length >= offset + value.length &&
    buffer.subarray(offset, offset + value.length).toString('ascii') === value
  );
}

function isMp3Frame(buffer: Buffer): boolean {
  return (
    buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0
  );
}

function detectMp4Like(buffer: Buffer): DetectedMedia | null {
  if (buffer.length < 12 || !matchesAscii(buffer, 4, 'ftyp')) {
    return null;
  }

  const brand = buffer.subarray(8, 12).toString('ascii');

  if (brand === 'M4A ') {
    return {
      family: 'audio',
      mimeType: 'audio/mp4',
      extension: 'm4a',
    };
  }

  if (
    [
      'isom',
      'iso2',
      'mp41',
      'mp42',
      'avc1',
      'M4V ',
      '3gp4',
      '3gp5',
      'qt  ',
    ].includes(brand)
  ) {
    return {
      family: 'video',
      mimeType: 'video/mp4',
      extension: 'mp4',
    };
  }

  return null;
}
