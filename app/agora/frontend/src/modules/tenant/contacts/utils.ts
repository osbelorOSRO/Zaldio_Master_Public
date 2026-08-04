import type { MetaInboxDirectoryContact } from "@/types/metaInbox";

export const fullName = (c: MetaInboxDirectoryContact) => {
  const parts = [c.firstName, c.lastName].filter(Boolean).join(" ");
  return parts || c.displayName || compactId(c);
};

export const compactId = (c: MetaInboxDirectoryContact) => {
  if (c.phone) return c.phone;
  const jid = c.actorExternalId.match(/^(\d{8,15})@/)?.[1];
  if (jid) return jid;
  if (c.actorExternalId.length > 22) return `${c.actorExternalId.slice(0, 10)}…${c.actorExternalId.slice(-8)}`;
  return c.actorExternalId;
};

export const stageLabel = (v?: string | null) =>
  String(v || "sin_thread").split("_").filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");

export const relativeTime = (v?: string | null) => {
  if (!v) return "—";
  const sec = Math.max(1, Math.floor((Date.now() - new Date(v).getTime()) / 1000));
  if (sec < 60) return "hace 1 min";
  const min = Math.floor(sec / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
};
