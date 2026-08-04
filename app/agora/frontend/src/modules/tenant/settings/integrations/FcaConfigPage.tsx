import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { revealFcaSessionField } from "@/services/fcaConfig.service";
import { ConfigField } from "./components/ConfigField";
import { EnabledToggle } from "./components/EnabledToggle";
import { Section } from "./components/Section";
import { MqttStatusBadge } from "./components/MqttStatusBadge";
import { EnabledBadge } from "./components/EnabledBadge";
import { CreateSessionModal } from "./components/CreateSessionModal";
import { useFcaSessions } from "./hooks/useFcaSessions";
import { useFcaMqttStatus } from "./hooks/useFcaMqttStatus";
import { ENCRYPTED_FIELDS, TABS, type SessionField, type Tab } from "./fcaShared";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";

export default function FcaConfigPage() {
  const [activeTab, setActiveTab] = useState<Tab>("conexion");
  const [showCreateModal, setShowCreateModal] = useState(false);

  const {
    sessions,
    selectedKey,
    setSelectedKey,
    loading,
    error,
    deletingKey,
    creating,
    createError,
    handleCreate,
    handleDelete,
    handleToggleEnabled,
    handleFieldSave,
  } = useFcaSessions();
  const mqttStatusBySession = useFcaMqttStatus();

  const selectedSession = useMemo(
    () => sessions.find((s) => s.session_key === selectedKey) ?? null,
    [sessions, selectedKey],
  );

  const field = (
    label: string,
    key: SessionField,
    opts?: { readOnly?: boolean; sensitive?: boolean; multiline?: boolean; hint?: string }
  ) => {
    if (!selectedSession) return null;
    const sessionKey = selectedSession.session_key;
    return (
      <ConfigField
        label={label}
        fieldKey={key}
        value={selectedSession[key] as string | null}
        onSave={(k, v) => handleFieldSave(sessionKey, k, v)}
        onReveal={ENCRYPTED_FIELDS.has(key) ? (k) => revealFcaSessionField(sessionKey, String(k)) : undefined}
        readOnly={opts?.readOnly}
        sensitive={opts?.sensitive ?? ENCRYPTED_FIELDS.has(key)}
        multiline={opts?.multiline}
        hint={opts?.hint}
      />
    );
  };

  if (loading) return <LoadingState className="p-8 text-sm text-muted-foreground" />;
  if (error) return <div className="p-8 text-destructive text-sm">{error}</div>;

  return (
    <section className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Integración Messenger Marketplace</h1>
          <p className="mt-2 text-sm text-muted-foreground">Canal Facebook Messenger y Marketplace vía fb-go — transporte MQTT sobre mautrix/meta. Cada sesión es un perfil de Facebook conectado en paralelo.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-primary bg-primary/10 px-4 py-2.5 text-xs font-bold text-primary transition hover:bg-primary/20"
        >
          <Plus size={14} /> Nueva sesión
        </button>
      </div>

      {/* ── Lista de sesiones ── */}
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              <th className="px-4 py-3">Sesión</th>
              <th className="px-4 py-3">Nombre</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">MQTT</th>
              <th className="px-4 py-3">Perfil conectado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {sessions.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                  <EmptyState className="text-sm text-muted-foreground">
                    No hay sesiones de Facebook configuradas todavía.
                  </EmptyState>
                </td>
              </tr>
            )}
            {sessions.map((s) => (
              <tr
                key={s.session_key}
                className={`border-b border-border last:border-0 cursor-pointer transition ${
                  selectedKey === s.session_key ? "bg-input" : "hover:bg-input/50"
                }`}
                onClick={() => setSelectedKey(s.session_key)}
              >
                <td className="px-4 py-3 font-mono text-foreground">{s.session_key}</td>
                <td className="px-4 py-3 text-secondary-foreground">{s.display_name || "—"}</td>
                <td className="px-4 py-3"><EnabledBadge enabled={s.enabled} /></td>
                <td className="px-4 py-3"><MqttStatusBadge status={mqttStatusBySession[s.session_key]} /></td>
                <td className="px-4 py-3 text-secondary-foreground">{s.fb_user_name || "—"}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-3">
                    <button aria-label="Editar sesión FCA" type="button" onClick={(e) => { e.stopPropagation(); setSelectedKey(s.session_key); }} className="text-muted-foreground hover:text-foreground">
                      <Pencil size={13} />
                    </button>
                    <button aria-label="Eliminar sesión FCA"
                      type="button"
                      onClick={(e) => { e.stopPropagation(); void handleDelete(s.session_key); }}
                      disabled={deletingKey === s.session_key}
                      className="text-muted-foreground hover:text-destructive disabled:opacity-40"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Detalle de la sesión seleccionada ── */}
      {selectedSession && (
        <div>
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
            {activeTab === "conexion" && (
              <div className="space-y-6">
                <Section title={`Estado — ${selectedSession.session_key}`}>
                  <EnabledToggle
                    value={selectedSession.enabled}
                    onToggle={(next) => handleToggleEnabled(selectedSession.session_key, next)}
                  />
                  <div className="py-3 border-b border-border">
                    <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-2">
                      Conexión MQTT
                    </span>
                    <MqttStatusBadge status={mqttStatusBySession[selectedSession.session_key]} />
                  </div>
                </Section>
                <Section title="Identidad conectada">
                  {field("Nombre visible", "display_name")}
                  {field("Facebook User ID", "fb_user_id", { readOnly: true })}
                  {field("Nombre del perfil", "fb_user_name", { readOnly: true })}
                </Section>
              </div>
            )}

            {activeTab === "sesion" && (
              <div>
                <Section title="Sesión de Facebook">
                  <p className="text-sm text-muted-foreground mb-4">Exporta las cookies con <strong>Cookie Editor</strong> (formato JSON) y pégalas aquí.</p>
                  {field("AppState", "app_state", {
                    sensitive: true,
                    multiline: true,
                  })}
                </Section>
              </div>
            )}
          </div>
        </div>
      )}

      {showCreateModal && (
        <CreateSessionModal
          onCreate={async (data) => {
            const ok = await handleCreate(data);
            if (ok) setShowCreateModal(false);
          }}
          onClose={() => setShowCreateModal(false)}
          saving={creating}
          error={createError}
        />
      )}
    </section>
  );
}
