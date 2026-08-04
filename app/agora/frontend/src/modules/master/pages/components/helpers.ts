import type { CreateMasterTenantInput, MasterTenant, MasterTenantSession } from "../../services/masterTenants.service";

export const INPUT_CLS =
  "w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

const NEUTRAL_BADGE = "text-foreground border-border bg-muted";

export const statusStyles: Record<MasterTenant["status"], string> = {
  active: NEUTRAL_BADGE,
  suspended: NEUTRAL_BADGE,
  archived: NEUTRAL_BADGE,
};

export const healthStyles = {
  ok: NEUTRAL_BADGE,
  fail: NEUTRAL_BADGE,
  unknown: "text-muted-foreground border-border bg-input",
} as const;

export const emptyForm: CreateMasterTenantInput = {
  id: "",
  name: "",
  subdomain: "",
  dbMode: "internal",
  operationalDbName: "",
  operationalDbHost: "",
  backendUrl: "",
  notes: "",
  frontendPublicUrl: "",
  websocketPublicUrl: "",
  waPublicUrl: "",
};

export const emptySessionForm = {
  sessionId: "",
  authFolder: "",
  label: "",
  start: true,
};

const dateFormatter = new Intl.DateTimeFormat("es-CL", {
  dateStyle: "medium",
  timeStyle: "short",
});

export const formatDate = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateFormatter.format(date);
};

export const healthBadgeClass = (value: boolean | null) => {
  if (value === true) return healthStyles.ok;
  if (value === false) return healthStyles.fail;
  return healthStyles.unknown;
};

export const extractSessionRuntimePhone = (session: MasterTenantSession): string | null => {
  const raw = (session.health as { numero?: unknown } | undefined)?.numero;
  if (typeof raw !== "string") return null;
  const normalized = raw.trim();
  return normalized || null;
};
