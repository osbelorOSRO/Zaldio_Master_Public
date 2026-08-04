import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  IWebsocketNotifierGateway,
  WEBSOCKET_NOTIFIER_GATEWAY,
} from '../../websocket-notifier/interfaces/websocket-notifier-gateway.interface';
import { WhatsappIdentityService } from './whatsapp-identity.service';
import {
  IThreadGateway,
  THREAD_GATEWAY,
  ThreadSelectorInput,
} from '../interfaces/thread-gateway.interface';
import {
  ContactRepository,
  ContactDirectoryRow,
} from '../repositories/contact.repository';

@Injectable()
export class ContactService {
  constructor(
    private readonly contacts: ContactRepository,
    @Inject(WEBSOCKET_NOTIFIER_GATEWAY)
    private readonly websocketNotifier: IWebsocketNotifierGateway,
    private readonly whatsappIdentity: WhatsappIdentityService,
    @Inject(THREAD_GATEWAY) private readonly thread: IThreadGateway,
  ) {}

  async listContacts(input: {
    search?: string;
    objectType?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    items: Omit<ContactDirectoryRow, 'totalCount'>[];
    total: number;
    limit: number;
    offset: number;
    hasNext: boolean;
  }> {
    const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
    const offset = Math.max(input.offset ?? 0, 0);
    const search = (input.search || '').trim();
    const objectType = (input.objectType || '').trim().toUpperCase();
    const hasSearch = search.length > 0;
    const hasObjectType = [
      'PAGE',
      'INSTAGRAM',
      'WHATSAPP',
      'FACEBOOK',
    ].includes(objectType);

    const rows = await this.contacts.listContacts({
      hasObjectType,
      objectType,
      hasSearch,
      search,
      limit,
      offset,
    });

    return {
      items: rows.map(({ totalCount: _totalCount, ...row }) => row),
      total: rows[0]?.totalCount ? Number(rows[0].totalCount) : 0,
      limit,
      offset,
      hasNext:
        offset + rows.length <
        (rows[0]?.totalCount ? Number(rows[0].totalCount) : 0),
    };
  }

  async createWhatsappContact(input: {
    phone: string;
    displayName?: string;
    firstName?: string;
    lastName?: string;
    rut?: string;
    address?: string;
    email?: string;
    notes?: string;
    city?: string;
    region?: string;
  }): Promise<
    | Omit<ContactDirectoryRow, 'totalCount'>
    | {
        actorExternalId: string;
        objectType: string;
        displayName: string;
        phone: string;
      }
  > {
    const phone = this.whatsappIdentity.normalizeWhatsappPhone(input.phone);
    const actorExternalId = `${phone}@s.whatsapp.net`;
    const displayName =
      input.displayName?.trim() ||
      [input.firstName?.trim(), input.lastName?.trim()]
        .filter(Boolean)
        .join(' ') ||
      phone;

    await this.contacts.upsertWhatsappContact({
      actorExternalId,
      displayName,
      phone,
      firstName: input.firstName ?? null,
      lastName: input.lastName ?? null,
      rut: input.rut ?? null,
      address: input.address ?? null,
      email: input.email ?? null,
      notes: input.notes ?? null,
      city: input.city ?? null,
      region: input.region ?? null,
      metadataJson: JSON.stringify({
        created_from: 'agenda',
        transport: 'baileys',
        jid: actorExternalId,
      }),
    });

    const result = await this.listContacts({
      search: actorExternalId,
      objectType: 'WHATSAPP',
      limit: 1,
      offset: 0,
    });
    return (
      result.items[0] || {
        actorExternalId,
        objectType: 'WHATSAPP',
        displayName,
        phone,
      }
    );
  }

  async updateContact(
    sessionId: string,
    input: {
      displayName?: string;
      firstName?: string;
      lastName?: string;
      phone?: string;
      rut?: string;
      address?: string;
      email?: string;
      notes?: string;
      city?: string;
      region?: string;
      comuna?: string;
    },
  ): Promise<{
    ok: boolean;
    sessionId: string;
    actorExternalId: string;
    objectType: string;
    contact: Record<string, string | null>;
  }> {
    const threadIdentity = await this.thread.getThreadIdentity(sessionId);
    if (!threadIdentity)
      throw new NotFoundException(`session_not_found:${sessionId}`);

    await this.contacts.upsertContactFields({
      actorExternalId: threadIdentity.actorExternalId,
      objectType: threadIdentity.objectType,
      displayName: input.displayName ?? null,
      firstName: input.firstName ?? null,
      lastName: input.lastName ?? null,
      phone: input.phone ?? null,
      rut: input.rut ?? null,
      address: input.address ?? null,
      email: input.email ?? null,
      notes: input.notes ?? null,
      city: input.city ?? null,
      region: input.region ?? null,
      comuna: input.comuna ?? null,
    });

    const updated = await this.thread.getThreadRow(sessionId);
    await this.websocketNotifier.notificarMetaInboxThreadUpsert({
      threadId: updated?.threadId,
      sessionId,
      actorExternalId: threadIdentity.actorExternalId,
      objectType: threadIdentity.objectType,
      displayName: input.displayName ?? updated?.displayName ?? undefined,
      phone: input.phone ?? updated?.phone ?? undefined,
      email: input.email ?? updated?.email ?? undefined,
      notes: input.notes ?? updated?.notes ?? undefined,
      city: input.city ?? updated?.city ?? undefined,
      threadStatus: updated?.threadStatus,
      attentionMode: updated?.attentionMode,
      threadStage: updated?.threadStage,
      lastMessageText: updated?.lastMessageText ?? undefined,
      lastDirection: updated?.lastDirection ?? undefined,
      lastMessageAt: updated?.lastMessageAt?.toISOString(),
    });

    return {
      ok: true,
      sessionId,
      actorExternalId: threadIdentity.actorExternalId,
      objectType: threadIdentity.objectType,
      contact: {
        displayName: input.displayName ?? updated?.displayName ?? 'Nuevo',
        firstName: input.firstName ?? null,
        lastName: input.lastName ?? null,
        phone: input.phone ?? updated?.phone ?? null,
        rut: input.rut ?? null,
        address: input.address ?? null,
        email: input.email ?? updated?.email ?? null,
        notes: input.notes ?? updated?.notes ?? null,
        city: input.city ?? updated?.city ?? null,
        region: input.region ?? null,
        comuna: input.comuna ?? null,
      },
    };
  }

  async updateContactForAutomation(
    input: ThreadSelectorInput & {
      displayName?: string;
      firstName?: string;
      lastName?: string;
      phone?: string;
      rut?: string;
      address?: string;
      email?: string;
      notes?: string;
      city?: string;
      region?: string;
      comuna?: string;
    },
  ): Promise<{
    ok: boolean;
    sessionId: string;
    actorExternalId: string;
    objectType: string;
    contact: Record<string, string | null>;
    thread: import('./thread.service').ThreadRow | null;
  }> {
    const sessionId = await this.thread.resolveSessionIdForAutomation(input);
    const result = await this.updateContact(sessionId, {
      displayName: input.displayName,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      rut: input.rut,
      address: input.address,
      email: input.email,
      notes: input.notes,
      city: input.city,
      region: input.region,
      comuna: input.comuna,
    });
    const thread = await this.thread.getThreadRow(sessionId);
    return { ...result, thread };
  }

  /**
   * Frente 2 de "salida de N8N, datos de contacto y análisis de lead"
   * (2026-08-01, Zaldio_Master/simplifica/alcance_salida_n8n_contacto_lead_v1.md):
   * completa el contacto con datos reales de `retrieveSubscriber` — el RUT
   * es el gate único (ver ContactRepository.applySubscriberInfoIfRutMissing).
   * Puro passthrough al repositorio, sin lógica de negocio propia acá — el
   * llamador (SimplificaEvaluationCompletionService) ya decidió qué datos
   * mandar y con qué nota.
   */
  applySubscriberInfoIfRutMissing(input: {
    actorExternalId: string;
    objectType: string;
    displayName: string | null;
    firstName: string | null;
    lastName: string | null;
    rut: string;
    address: string | null;
    comuna: string | null;
    region: string | null;
    email: string | null;
    note: string;
  }): Promise<void> {
    return this.contacts.applySubscriberInfoIfRutMissing(input);
  }
}
