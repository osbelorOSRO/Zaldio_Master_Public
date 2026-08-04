import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  IMessageGateway,
  MESSAGE_GATEWAY,
} from '../../baileys/interfaces/message-gateway.interface';
import { ThreadEventService } from './thread-event.service';
import {
  WhatsappIdentityRepository,
  ThreadIdentityRow,
} from '../repositories/whatsapp-identity.repository';

@Injectable()
export class WhatsappIdentityService {
  private readonly logger = new Logger(WhatsappIdentityService.name);

  constructor(
    private readonly repo: WhatsappIdentityRepository,
    @Inject(MESSAGE_GATEWAY) private readonly baileysSender: IMessageGateway,
    private readonly threadEvent: ThreadEventService,
  ) {}

  async resolveWhatsappIdentity(input: {
    sessionId?: string;
    actorExternalId?: string;
    phone?: string;
  }) {
    const sessionId = String(input.sessionId || '').trim();
    let actorExternalId = String(input.actorExternalId || '').trim();
    const phone = this.tryNormalizeWhatsappPhone(input.phone);
    const phoneJid = phone ? `${phone}@s.whatsapp.net` : '';

    let threadRow: ThreadIdentityRow | null = null;
    if (sessionId) {
      const threadRows = await this.repo.findThreadIdentityBySession(sessionId);
      threadRow = threadRows[0] || null;
      actorExternalId = actorExternalId || threadRow?.actorExternalId || '';
    }

    const contactRows = await this.repo.findContactByActorOrPhone(
      actorExternalId,
      phoneJid,
      phone || '',
    );
    const contactRow = contactRows[0] || null;

    const messageRows = await this.repo.findLatestWhatsappMessageMeta(
      sessionId,
      actorExternalId || contactRow?.actorExternalId || '',
    );
    const messageWa = messageRows[0]?.contentJson?.wa || {};
    const contactWa = contactRow?.metadata?.wa || {};

    const pnJid = this.firstNonEmptyString(
      [
        messageWa.pnJid,
        contactWa.pnJid,
        messageWa.remoteJidAlt,
        contactWa.remoteJidAlt,
        contactRow?.actorExternalId,
        actorExternalId,
        phoneJid,
      ],
      (value) => this.isWhatsappPnJid(value),
    );

    const lidJid = this.firstNonEmptyString(
      [
        messageWa.lidJid,
        contactWa.lidJid,
        messageWa.remoteJid,
        contactWa.remoteJid,
        contactRow?.actorExternalId,
        actorExternalId,
      ],
      (value) => this.isWhatsappLidJid(value),
    );

    const resolvedActor =
      pnJid || contactRow?.actorExternalId || actorExternalId || lidJid || null;
    const resolvedPhone =
      phone ||
      this.extractPhoneFromWhatsappJid(pnJid) ||
      contactRow?.phone ||
      this.extractPhoneFromWhatsappJid(resolvedActor);
    const currentBlockStatus =
      typeof contactWa.blockStatus === 'string' && contactWa.blockStatus.trim()
        ? contactWa.blockStatus.trim().toLowerCase()
        : null;
    const currentBlockJidUsed =
      typeof contactWa.blockJidUsed === 'string' &&
      contactWa.blockJidUsed.trim()
        ? contactWa.blockJidUsed.trim()
        : null;

    return {
      sessionId: sessionId || threadRow?.sessionId || null,
      actorExternalId: resolvedActor,
      phone: resolvedPhone || null,
      pnJid,
      lidJid,
      preferredBlockJid: lidJid || pnJid || resolvedActor,
      hasLidMapping: Boolean(pnJid && lidJid),
      displayName: contactRow?.displayName || null,
      currentBlockStatus,
      currentBlockJidUsed,
      source: {
        thread: Boolean(threadRow),
        contact: Boolean(contactRow),
        message: Boolean(messageRows[0]),
      },
    };
  }

  async updateBlockStatus(input: {
    action: 'block' | 'unblock';
    sessionId?: string;
    actorExternalId?: string;
    phone?: string;
  }) {
    if (input.action !== 'block' && input.action !== 'unblock') {
      throw new BadRequestException('invalid_block_action');
    }

    const identity = await this.resolveWhatsappIdentity(input);
    if (!identity.preferredBlockJid && !identity.phone) {
      throw new BadRequestException('whatsapp_identity_not_resolved');
    }

    const blockStatus = input.action === 'block' ? 'blocked' : 'unblocked';
    if (identity.currentBlockStatus === blockStatus) {
      return {
        success: true,
        action: input.action,
        blockStatus,
        identity,
        gatewayResult: null,
        noop: true,
      };
    }

    const gatewayResult = await this.baileysSender.updateBlockStatus({
      action: input.action,
      phone: identity.phone,
      pnJid: identity.pnJid,
      lidJid: identity.lidJid,
      jid: identity.preferredBlockJid,
    });

    this.logger.log(
      `WHATSAPP[BLOCK_STATUS] action=${input.action} sessionId=${identity.sessionId || 'n/a'} ` +
        `actor=${identity.actorExternalId || 'n/a'} jidUsed=${gatewayResult?.jidUsed || 'n/a'}`,
    );

    const blockUpdatedAt = new Date().toISOString();
    const metadataPatch = {
      blockStatus,
      blockUpdatedAt,
      blockJidUsed: gatewayResult?.jidUsed || null,
      blockCandidates: gatewayResult?.candidates || [],
    };

    if (identity.actorExternalId) {
      await this.repo.runInTransaction(async (tx) => {
        const updatedRows = await this.repo.updateContactBlockMetadata(
          identity.actorExternalId!,
          JSON.stringify(metadataPatch),
          tx,
        );
        const updatedAt = updatedRows[0]?.updatedAt ?? new Date(blockUpdatedAt);

        if (identity.sessionId) {
          await this.threadEvent.recordThreadEvent(
            {
              sessionId: identity.sessionId,
              actorExternalId: identity.actorExternalId!,
              objectType: 'WHATSAPP',
              eventType:
                input.action === 'block'
                  ? 'WHATSAPP_BLOCKED'
                  : 'WHATSAPP_UNBLOCKED',
              eventSource: 'HUMAN',
              provider: 'BAILEYS',
              metadata: { identity, gatewayResult },
              dedupeKey: `WHATSAPP_BLOCK:${input.action}:${identity.sessionId}:${updatedAt.toISOString()}`,
              occurredAt: updatedAt,
            },
            tx,
          );
        }
      });
    }

    return {
      success: true,
      action: input.action,
      blockStatus,
      identity,
      gatewayResult,
    };
  }

  async listWhatsappAdLeadStats(input: { sourceId?: string; limit?: number }) {
    const sourceId = String(input.sourceId || '').trim();
    const limit = Math.max(1, Math.min(Number(input.limit) || 500, 1000));

    const items = await this.repo.listWaAdLeadStats(sourceId, limit);
    const leads = await this.repo.listWaAdLeads(sourceId);

    return { items, leads, total: items.length };
  }

  async listFcaMarketplaceLeadStats(input: {
    sourceId?: string;
    limit?: number;
  }) {
    const sourceId = String(input.sourceId || '').trim();
    const limit = Math.max(1, Math.min(Number(input.limit) || 500, 1000));

    const items = await this.repo.listFcaMarketplaceLeadStats(sourceId, limit);
    const leads = await this.repo.listFcaMarketplaceLeads(sourceId);

    return { items, leads, total: items.length };
  }

  normalizeWhatsappPhone(value: string): string {
    const digits = String(value || '').replace(/\D/g, '');
    if (!digits) throw new BadRequestException('phone_required');
    if (digits.length < 8 || digits.length > 15) {
      throw new BadRequestException('invalid_whatsapp_phone');
    }
    return digits;
  }

  tryNormalizeWhatsappPhone(value: unknown): string | null {
    const digits = String(value || '').replace(/\D/g, '');
    if (!digits || digits.length < 8 || digits.length > 15) return null;
    return digits;
  }

  extractPhoneFromWhatsappJid(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const match = value.match(/^(\d{8,15})@/) || value.match(/^(\d{8,15})$/);
    return match?.[1] || null;
  }

  firstNonEmptyString(
    values: unknown[],
    predicate?: (value: string) => boolean,
  ): string | null {
    for (const value of values) {
      if (typeof value !== 'string') continue;
      const cleaned = value.trim();
      if (!cleaned) continue;
      if (!predicate || predicate(cleaned)) return cleaned;
    }
    return null;
  }

  isWhatsappPnJid(value: string): boolean {
    const lower = String(value || '').toLowerCase();
    return lower.endsWith('@s.whatsapp.net') || lower.endsWith('@whatsapp.net');
  }

  isWhatsappLidJid(value: string): boolean {
    const lower = String(value || '').toLowerCase();
    return lower.endsWith('@lid') || lower.endsWith('@lid.c.us');
  }
}
