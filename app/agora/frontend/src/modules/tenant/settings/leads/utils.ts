import type { LeadRow } from "@/services/leads.service";
import { COL_VIS_STORE, DEFAULT_VISIBLE, type ColKey } from "./constants";

const pad = (n: number) => String(n).padStart(2, "0");
const fmtDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function monthRange(): { dateFrom: string; dateTo: string } {
  const now = new Date();
  return {
    dateFrom: fmtDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    dateTo:   fmtDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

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

export const stageLabel = (v?: string | null) =>
  String(v || "inicio").split("_").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");

export const displayName = (r: LeadRow) =>
  [r.first_name, r.last_name].filter(Boolean).join(" ") || r.display_name || r.actor_external_id.slice(0, 20);

export const loadColVisibility = (): Record<ColKey, boolean> => {
  try {
    const raw = localStorage.getItem(COL_VIS_STORE);
    return raw ? { ...DEFAULT_VISIBLE, ...JSON.parse(raw) } : DEFAULT_VISIBLE;
  } catch { return DEFAULT_VISIBLE; }
};
