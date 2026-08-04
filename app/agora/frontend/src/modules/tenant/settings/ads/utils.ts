import type { WhatsappAdLeadRow, WhatsappAdLeadStatsItem } from "@/types/metaInbox";

export const formatDate = (value?: string | null) => {
  if (!value) return "sin registro";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "sin registro";
  return date.toLocaleString("es-CL", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
};

const csvEscape = (value: unknown) => {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
};

export const downloadCsv = (rows: WhatsappAdLeadRow[], ads: WhatsappAdLeadStatsItem[]) => {
  const bySource = new Map(ads.map((ad) => [ad.sourceId, ad]));
  const header = [
    "sourceId", "title", "sourceUrl", "thumbnailUrl", "originalImageUrl",
    "sessionId", "actorExternalId", "pnJid", "lidJid",
    "firstMessageText", "firstSeenAt", "lastSeenAt", "seenCount",
  ];
  const lines = [
    header.join(","),
    ...rows.map((row) => {
      const ad = bySource.get(row.sourceId);
      return [
        row.sourceId, ad?.title, ad?.sourceUrl, ad?.thumbnailUrl, ad?.originalImageUrl,
        row.sessionId, row.actorExternalId, row.pnJid, row.lidJid,
        row.firstMessageText, row.firstSeenAt, row.lastSeenAt, row.seenCount,
      ].map(csvEscape).join(",");
    }),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `whatsapp-ad-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};
