import { SessionManager } from '../session-manager.js';
import axios from 'axios';
import { env } from '../../config/env.js';
import { toBaileysOutgoingCommand } from './baileys-outgoing-command.js';
import { resolveTenantBackendUrl } from '../../infrastructure/config/tenant-backend-routing.repository.js';

export interface SendMediaInput {
  destino?: string;
  actorExternalId?: string;
  recipientId?: string;
  sessionId?: string;
  tipoId?: 'jid' | 'lid';
  tipo: 'image' | 'audio' | 'video' | 'document' | 'sticker';
  url_archivo?: string;
  contenido?: unknown;
  payload?: unknown;
  message?: unknown;
  media?: unknown;
}

export class SendMediaUseCase {
  constructor(private readonly sessionManager: SessionManager) {}

  private assertTrustedMediaUrl(rawUrl: string): URL {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new Error('URL de archivo multimedia invalida');
    }

    const mediaBase = new URL(env.mediaBaseUrl);
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.host !== mediaBase.host ||
      !this.isSafeUploadsPath(parsed.pathname)
    ) {
      throw new Error('URL de archivo multimedia no confiable');
    }

    return parsed;
  }

  private isSafeUploadsPath(pathname: string): boolean {
    if (pathname.includes('\\') || /%2f|%5c/i.test(pathname)) return false;

    let prefix: string;
    if (pathname.startsWith('/uploads/')) {
      prefix = '/uploads/';
    } else if (pathname.startsWith('/agora-media/')) {
      prefix = '/agora-media/';
    } else if (pathname.startsWith('/stickers/')) {
      const relative = pathname.slice('/stickers/'.length);
      return (
        !!relative &&
        !relative.includes('/') &&
        !relative.includes('..') &&
        /^[\w\-. ]+\.webp$/i.test(decodeURIComponent(relative))
      );
    } else {
      return false;
    }

    let relative = pathname.slice(prefix.length);
    if (!relative) return false;

    // /agora-media/ admite un subdirectorio de tenant: <tenantId>/<filename>
    if (prefix === '/agora-media/' && relative.includes('/')) {
      const slashIdx = relative.indexOf('/');
      const tenantPart = relative.slice(0, slashIdx);
      const rest = relative.slice(slashIdx + 1);
      if (!tenantPart || !/^[a-z0-9-]+$/.test(tenantPart) || !rest || rest.includes('/')) return false;
      relative = rest;
    } else if (relative.includes('/')) {
      return false;
    }

    let decoded: string;
    try {
      decoded = decodeURIComponent(relative);
    } catch {
      return false;
    }
    if (decoded !== relative || decoded.includes('..') || decoded.startsWith('.')) {
      return false;
    }

    return /^[a-f0-9-]{36}(?:_(?:wa|ig))?\.(?:jpg|png|gif|webp|ogg|mp3|wav|m4a|mp4|webm|pdf)$/i.test(decoded);
  }

  private resolveInternalDownloadUrl(rawUrl: string, tenantId?: string | null): string {
    const parsed = this.assertTrustedMediaUrl(rawUrl);
    // Archivos en MinIO son públicos — usar URL directa
    if (parsed.pathname.startsWith('/agora-media/') || parsed.pathname.startsWith('/stickers/')) {
      return rawUrl;
    }
    // Legacy disco local — bajar del API backend
    const apiBackendUrl = resolveTenantBackendUrl(tenantId);
    return `${apiBackendUrl}${parsed.pathname}${parsed.search}`;
  }

  async execute(input: SendMediaInput): Promise<void> {
    const command = toBaileysOutgoingCommand(input);
    const session = this.sessionManager.getSession(input.sessionId);

    const downloadUrl = this.resolveInternalDownloadUrl(command.url_archivo!, session.tenantId);
    const { data } = await axios.get(downloadUrl, {
      responseType: 'arraybuffer',
      maxContentLength: 50 * 1024 * 1024,
      maxBodyLength: 50 * 1024 * 1024,
      timeout: env.proxyTimeoutMs,
    });
    const buffer = Buffer.from(data);

    if (!buffer.length) {
      throw new Error('No se pudo descargar archivo multimedia');
    }

    let content: any;

    switch (command.tipo) {
      case 'image':
        content = {
          image: buffer,
          ...(command.text && { caption: command.text }),
        };
        break;

      case 'audio':
        content = {
          audio: buffer,
          mimetype: 'audio/ogg; codecs=opus',
          ptt: true,
        };
        break;

      case 'video':
        content = {
          video: buffer,
          ...(command.text && { caption: command.text }),
        };
        break;

      case 'document':
        content = {
          document: buffer,
          fileName: command.fileName || command.url_archivo!.split('/').pop() || 'document.pdf',
          mimetype: command.mimeType || 'application/pdf',
          ...(command.text && { caption: command.text }),
        };
        break;

      case 'sticker':
        content = { sticker: buffer };
        break;

      default:
        throw new Error(`Tipo no soportado: ${command.tipo}`);
    }

    await session.gateway.sendMessage(command.to, content);
    session.runtimeState.markOutgoing();
  }
}
