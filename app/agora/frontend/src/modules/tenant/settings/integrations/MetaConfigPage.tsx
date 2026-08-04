import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Camera, MessageCircle, Network, Pencil, Save, Settings2, X } from "lucide-react";
import { getMetaConfig, revealMetaField, updateMetaConfig, type MetaConfig } from "@/services/metaConfig.service";

const metaConfigKey = ["integrations", "meta-config"] as const;

type Tab = "basic" | "messenger" | "instagram" | "graph";

const ENCRYPTED_FIELDS = new Set([
  "app_secret",
  "meta_page_access_token",
  "meta_ig_access_token",
  "admin_access_token",
]);

import { env } from "@/lib/env";
const WEBHOOK_URL = `${env.apiUrl}/webhooks/meta`;

// ─── Componente campo editable ───────────────────────────────────────────────
function ConfigField({
  label,
  fieldKey,
  value,
  onSave,
  readOnly = false,
  sensitive = false,
}: {
  label: string;
  fieldKey: keyof MetaConfig;
  value: string | null | undefined;
  onSave: (key: keyof MetaConfig, val: string) => Promise<void>;
  readOnly?: boolean;
  sensitive?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [showValue, setShowValue] = useState(false);
  const [revealedValue, setRevealedValue] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const displayValue = value ?? "";

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const handleReveal = async () => {
    if (showValue) {
      setShowValue(false);
      setRevealedValue(null);
      return;
    }
    if (revealedValue) {
      setShowValue(true);
      return;
    }
    setRevealing(true);
    try {
      const val = await revealMetaField(String(fieldKey));
      setRevealedValue(val ?? "");
      setShowValue(true);
    } finally {
      setRevealing(false);
    }
  };

  const handleEdit = () => {
    setDraft("");
    setEditing(true);
  };

  const handleCancel = () => {
    setEditing(false);
    setDraft("");
  };

  const handleSave = async () => {
    if (!draft.trim()) return;
    setSaving(true);
    try {
      await onSave(fieldKey, draft.trim());
      setEditing(false);
      setDraft("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="py-3 border-b border-border last:border-0">
      <label htmlFor={`meta-config-${fieldKey}`} className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-1">{label}</label>
      {editing ? (
        <div className="flex items-center gap-2 mt-1">
          <input
            id={`meta-config-${fieldKey}`}
            ref={inputRef}
            className="flex-1 rounded border border-border bg-input px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary"
            type={sensitive ? "password" : "text"}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={sensitive ? "Ingresa el nuevo valor" : displayValue || "—"}
          />
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !draft.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-[11px] font-medium text-foreground hover:bg-input disabled:opacity-40 transition"
          >
            <Save size={12} /> {saving ? "..." : "Guardar"}
          </button>
          <button aria-label="Cancelar edición" type="button" onClick={handleCancel} className="text-muted-foreground hover:text-foreground">
            <X size={14} />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 mt-1">
          <div className="flex-1 rounded border border-border bg-input px-3 py-1.5 text-xs text-secondary-foreground min-h-[30px] break-all">
            {sensitive
              ? showValue
                ? (revealedValue || <span className="text-muted-foreground">No configurado</span>)
                : (displayValue || <span className="text-muted-foreground">No configurado</span>)
              : (displayValue || <span className="text-muted-foreground">No configurado</span>)
            }
          </div>
          {sensitive && displayValue && (
            <button type="button" onClick={handleReveal} disabled={revealing} className="text-muted-foreground hover:text-foreground disabled:opacity-40">
              {revealing ? <span className="text-[10px]">...</span> : showValue ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          )}
          {!readOnly && (
            <button aria-label="Editar configuración" type="button" onClick={handleEdit} className="text-muted-foreground hover:text-primary">
              <Pencil size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Sección interna ─────────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-primary mb-3">{title}</p>
      {children}
    </div>
  );
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
const TABS: { key: Tab; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { key: "basic",     label: "Basic",         Icon: Settings2 },
  { key: "messenger", label: "Messenger",     Icon: MessageCircle },
  { key: "instagram", label: "Instagram",     Icon: Camera },
  { key: "graph",     label: "API Graph",     Icon: Network },
];

// ─── Página principal ─────────────────────────────────────────────────────────
export default function MetaConfigPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>("basic");

  const { data: config = {}, isLoading: loading, isError } = useQuery({
    queryKey: metaConfigKey,
    queryFn: getMetaConfig,
  });
  const error = isError ? "No se pudo cargar la configuración" : null;

  const handleSave = async (key: keyof MetaConfig, value: string) => {
    const updated = await updateMetaConfig({ [key]: value });
    qc.setQueryData(metaConfigKey, updated);
  };

  const field = (
    label: string,
    key: keyof MetaConfig,
    opts?: { readOnly?: boolean; sensitive?: boolean }
  ) => (
    <ConfigField
      label={label}
      fieldKey={key}
      value={config[key] as string | null}
      onSave={handleSave}
      readOnly={opts?.readOnly}
      sensitive={opts?.sensitive ?? ENCRYPTED_FIELDS.has(key)}
    />
  );

  if (loading) return <div className="p-8 text-muted-foreground text-sm">Cargando...</div>;
  if (error) return <div className="p-8 text-destructive text-sm">{error}</div>;

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Configuración Meta</h1>
        <p className="mt-2 text-sm text-muted-foreground">Facebook Developer App — tokens, webhooks y accesos de la plataforma.</p>
      </div>

      <div className="flex gap-1 border-b border-border">
        {TABS.map(({ key, label, Icon }) => (
          <button
            type="button"
            key={key}
            onClick={() => setActiveTab(key)}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] transition-all border-b-2 -mb-px ${
              activeTab === key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon size={13} />
            {label}
          </button>
        ))}
      </div>

      <div className="pt-6">

        {activeTab === "basic" && (
          <div className="grid grid-cols-2 gap-x-6">
            <div>
              {field("Identificador de la app", "app_id")}
              {field("Dominios de la app", "app_domains")}
              {field("URL de la política de privacidad", "privacy_policy_url")}
            </div>
            <div>
              {field("Clave secreta de la app", "app_secret", { sensitive: true })}
              {field("Espacio de nombres", "namespace")}
              {field("Correo electrónico de contacto", "contact_email")}
              {field("URL de Condiciones del servicio", "terms_of_service_url")}
            </div>
          </div>
        )}

        {activeTab === "messenger" && (
          <div className="space-y-6">
            <Section title="Webhook">
              <ConfigField
                label="URL de devolución de llamada"
                fieldKey={"app_id" as keyof MetaConfig}
                value={WEBHOOK_URL}
                onSave={async () => {}}
                readOnly
              />
              {field("Token de verificación", "meta_verify_token")}
            </Section>
            <Section title="Token de acceso">
              {field("Token de acceso de la página", "meta_page_access_token", { sensitive: true })}
            </Section>
          </div>
        )}

        {activeTab === "instagram" && (
          <div className="space-y-6">
            <Section title="Webhook">
              <ConfigField
                label="URL de devolución de llamada"
                fieldKey={"app_id" as keyof MetaConfig}
                value={WEBHOOK_URL}
                onSave={async () => {}}
                readOnly
              />
              {field("Token de verificación", "meta_ig_verify_token")}
            </Section>
            <Section title="Token de acceso">
              {field("Token de acceso de Instagram", "meta_ig_access_token", { sensitive: true })}
            </Section>
          </div>
        )}

        {activeTab === "graph" && (
          <div className="space-y-6">
            <Section title="Fan Page">
              <p className="text-sm text-muted-foreground mb-3">
                ID numérico de la Fan Page de Facebook. Se usa en el flujo de posteos programados.
              </p>
              {field("Fanpage ID", "fanpage_id")}
            </Section>
            <Section title="Token de acceso de páginas">
              <p className="text-sm text-muted-foreground mb-3">
                Token de larga duración para operaciones con la Graph API. No se usa en el flujo de mensajería.
              </p>
              {field("Admin Access Token", "admin_access_token", { sensitive: true })}
            </Section>
          </div>
        )}

      </div>
    </section>
  );
}
