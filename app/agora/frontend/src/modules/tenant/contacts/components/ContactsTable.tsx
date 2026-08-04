import { Edit2, Loader2, MessageCircle } from "lucide-react";
import type { MetaInboxDirectoryContact } from "@/types/metaInbox";
import { tdCls, thCls, type ColKey } from "../constants";
import { compactId, fullName, relativeTime, stageLabel } from "../utils";

interface Props {
  items: MetaInboxDirectoryContact[];
  loading: boolean;
  search: string;
  colVisible: Record<ColKey, boolean>;
  preparingFor: string | null;
  onOpenInbox: (contact: MetaInboxDirectoryContact) => void;
  onEditContact: (contact: MetaInboxDirectoryContact) => void;
}

export function ContactsTable({
  items,
  loading,
  search,
  colVisible,
  preparingFor,
  onOpenInbox,
  onEditContact,
}: Props) {
  const vis = (key: ColKey) => colVisible[key];

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 size={16} className="animate-spin" /> Cargando contactos...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        No hay contactos{search ? " con ese criterio" : ""} en este canal.
      </div>
    );
  }

  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-b border-border bg-muted/40">
          {vis("nombre")    && <th className={thCls}>Nombre completo</th>}
          {vis("telefono")  && <th className={thCls}>Teléfono / ID</th>}
          {vis("email")     && <th className={thCls}>Email</th>}
          {vis("rut")       && <th className={thCls}>RUT</th>}
          {vis("direccion") && <th className={thCls}>Dirección</th>}
          {vis("ciudad")    && <th className={thCls}>Ciudad</th>}
          {vis("region")    && <th className={thCls}>Región</th>}
          {vis("notas")     && <th className={thCls}>Notas</th>}
          {vis("stage")     && <th className={thCls}>Stage</th>}
          {vis("lifecycle") && <th className={thCls}>Lifecycle</th>}
          {vis("actividad") && <th className={thCls}>Actividad</th>}
          {vis("acciones")  && <th className={thCls + " text-right"}>Acciones</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {items.map((contact) => {
          const name      = fullName(contact);
          const id        = compactId(contact);
          const canInbox  = !!contact.lastThreadSessionId || contact.objectType === "WHATSAPP";
          const inboxLabel = contact.lastThreadSessionId ? "Inbox" : "Iniciar";
          const preparing = preparingFor === contact.actorExternalId;
          const canEdit   = !!contact.lastThreadSessionId;

          return (
            <tr
              key={`${contact.objectType}:${contact.actorExternalId}`}
              className="transition-colors hover:bg-muted/30"
            >
              {vis("nombre") && (
                <td className={tdCls}>
                  <p className="font-semibold text-foreground">{name}</p>
                  {contact.displayName && name !== contact.displayName && (
                    <p className="text-xs text-muted-foreground">{contact.displayName}</p>
                  )}
                </td>
              )}
              {vis("telefono") && (
                <td className={tdCls + " font-mono text-xs text-muted-foreground"}>{id}</td>
              )}
              {vis("email") && (
                <td className={tdCls + " text-muted-foreground"}>
                  {contact.email || <span className="text-border">—</span>}
                </td>
              )}
              {vis("rut") && (
                <td className={tdCls + " text-muted-foreground"}>
                  {contact.rut || <span className="text-border">—</span>}
                </td>
              )}
              {vis("direccion") && (
                <td className={tdCls + " text-muted-foreground"}>
                  {contact.address || <span className="text-border">—</span>}
                </td>
              )}
              {vis("ciudad") && (
                <td className={tdCls + " text-muted-foreground"}>
                  {contact.city || <span className="text-border">—</span>}
                </td>
              )}
              {vis("region") && (
                <td className={tdCls + " text-muted-foreground"}>
                  {contact.region || <span className="text-border">—</span>}
                </td>
              )}
              {vis("notas") && (
                <td className={tdCls + " max-w-48 text-muted-foreground"}>
                  <p className="truncate text-xs">{contact.notes || <span className="text-border">—</span>}</p>
                </td>
              )}
              {vis("stage") && (
                <td className={tdCls}>
                  <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    {stageLabel(contact.lastThreadStage)}
                  </span>
                </td>
              )}
              {vis("lifecycle") && (
                <td className={tdCls + " text-xs text-muted-foreground"}>
                  {contact.actorLifecycleState || "—"}
                </td>
              )}
              {vis("actividad") && (
                <td className={tdCls + " whitespace-nowrap text-xs text-muted-foreground"}>
                  {relativeTime(contact.lastMessageAt)}
                </td>
              )}
              {vis("acciones") && (
                <td className={tdCls}>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void onOpenInbox(contact)}
                      disabled={!canInbox || preparing}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-secondary px-3 text-xs font-medium text-foreground transition hover:bg-card disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {preparing
                        ? <Loader2 size={12} className="animate-spin" />
                        : <MessageCircle size={12} />}
                      {preparing ? "..." : inboxLabel}
                    </button>
                    <button aria-label="Editar contacto"
                      type="button"
                      onClick={() => onEditContact(contact)}
                      disabled={!canEdit}
                      title={canEdit ? "Editar contacto" : "Requiere conversación activa"}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground transition hover:bg-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Edit2 size={13} />
                    </button>
                  </div>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
