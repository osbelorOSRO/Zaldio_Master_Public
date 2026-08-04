import React, { useMemo, useState } from "react";
import {
  Bot,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  PanelRightClose,
  RefreshCw,
  Save,
  UserCircle,
} from "lucide-react";
import type { MetaInboxContactUpdate, MetaInboxThread } from "@/types/metaInbox";
import { ATTENTION_MODE_OPTIONS, THREAD_STATUS_OPTIONS } from "../constants";
import { assignmentSourceLabel, formatRelativeTs } from "../utils";
import { s } from "../styles";
import { SalesAnalysisPanel } from "./SalesAnalysisPanel";
import { StageControlPanel } from "./stageControl/StageControlPanel";
import { CopysPlanesPanel } from "./CopysPlanesPanel";
import { useSalesAnalysis } from "../hooks/useSalesAnalysis";

interface Props {
  thread: MetaInboxThread;
  contactForm: MetaInboxContactUpdate;
  savingContact: boolean;
  savingThreadControl: boolean;
  assigningThread: boolean;
  releasingThread: boolean;
  canManualAssign: boolean;
  canRelease: boolean;
  canArchiveThread: boolean;
  assignmentUsers: Array<{ id: number; label: string }>;
  width?: number;
  className?: string;
  onClose: () => void;
  onContactFormChange: (patch: Partial<MetaInboxContactUpdate>) => void;
  onSaveContact: () => void;
  onThreadControlChange: (patch: { threadStatus?: string; attentionMode?: string; threadStage?: string }) => void;
  onReopen: () => void;
  onCreateNewAttention: () => void;
  onAssign: (userId: number) => void;
  onRelease: () => void;
}

const sectionHeader = (
  icon: React.ReactNode,
  label: string,
  open: boolean,
  toggle: () => void,
) => (
  <button
    type="button"
    onClick={toggle}
    className="flex w-full items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
  >
    <span className="flex items-center gap-1.5">
      {icon}
      {label}
    </span>
    {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
  </button>
);

export const ContactPanel: React.FC<Props> = ({
  thread,
  contactForm,
  savingContact,
  savingThreadControl,
  assigningThread,
  releasingThread,
  className,
  canManualAssign,
  canRelease,
  canArchiveThread,
  assignmentUsers,
  width,
  onClose,
  onContactFormChange,
  onSaveContact,
  onThreadControlChange,
  onReopen,
  onCreateNewAttention,
  onAssign,
  onRelease,
}) => {
  const isWhatsapp = String(thread.objectType || "").toUpperCase() === "WHATSAPP";
  const isArchived = thread.threadStatus === "ARCHIVED";
  const isClosed = thread.threadStatus === "CLOSED";
  const isArchivedOrClosed = isArchived || isClosed;
  const assignedLabel = thread.assignedDisplayName || thread.assignedUsername || null;
  const assignmentLabel = assignmentSourceLabel(thread.assignmentSource);
  const [assigneeDraft, setAssigneeDraft] = useState<{ sessionId: string; value: string } | null>(null);
  const [threadOpen, setThreadOpen] = useState(true);
  const [actorOpen, setActorOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(true);
  const { form: salesForm, saving: savingSales, saved: salesSaved, handleChange: onSalesChange, handleToggleTag, handleSave: onSaveSales } = useSalesAnalysis(thread.sessionId);
  const canOperateAssignment = canManualAssign && !isArchivedOrClosed;
  const threadStatusOptions = canArchiveThread
    ? THREAD_STATUS_OPTIONS
    : THREAD_STATUS_OPTIONS.filter((s) => s !== "ARCHIVED");

  const selectedAssigneeId =
    assigneeDraft?.sessionId === thread.sessionId
      ? assigneeDraft.value
      : thread.assignedUserId
        ? String(thread.assignedUserId)
        : "";

  const assignmentOptions = useMemo(
    () => assignmentUsers.filter((user) => user.id > 0),
    [assignmentUsers],
  );

  const mp = (thread.metadata as Record<string, unknown> | null)?.["marketplace"] as
    | Record<string, string | null>
    | undefined;

  return (
    <aside
      className={`${s.contactAside} ${className ?? "shrink-0"}`}
      style={width !== undefined ? { width } : undefined}
    >
      <div className={s.contactHead}>
        <h2 className={s.contactTitle}>Detalle</h2>
        <button
          type="button"
          onClick={onClose}
          className={s.closeButton}
          aria-label="Cerrar detalle"
          title="Cerrar detalle"
        >
          <PanelRightClose size={16} />
        </button>
      </div>

      {isArchived && (
        <button
          type="button"
          onClick={onReopen}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-input transition"
        >
          <RefreshCw size={14} />
          Nueva atención
        </button>
      )}
      {isClosed && isWhatsapp && (
        <button
          type="button"
          onClick={onCreateNewAttention}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-input transition"
        >
          <RefreshCw size={14} />
          Nueva atención
        </button>
      )}
      {isClosed && !isWhatsapp && (
        <div className="rounded-md border border-border bg-input px-3 py-2 text-xs text-muted-foreground">
          Este hilo está cerrado. No se reutiliza; debe crearse una nueva atención desde el origen.
        </div>
      )}

      {/* ── Hilo ── */}
      <div className="border-t border-border pt-3">
        {sectionHeader(<MessageSquare size={13} />, "Hilo", threadOpen, () => setThreadOpen((v) => !v))}
        {threadOpen && (
          <div className="mt-2 space-y-2">
            <div className={s.contactInput}>
              Asignado: {assignedLabel ?? "Sin asignar"}
            </div>
            {assignedLabel && assignmentLabel && (
              <div className={s.contactInput}>Origen: {assignmentLabel}</div>
            )}
            {thread.queueEnteredAt && !thread.assignedUserId && (
              <div className={s.contactInput}>
                En cola: {formatRelativeTs(thread.queueEnteredAt)}
              </div>
            )}
            {canOperateAssignment && (
              <div className="flex gap-2">
                <select
                  value={selectedAssigneeId}
                  onChange={(e) => setAssigneeDraft({ sessionId: thread.sessionId, value: e.target.value })}
                  disabled={assigningThread || assignmentOptions.length === 0}
                  className={`${s.contactInput} flex-1`}
                  aria-label="Usuario asignado"
                >
                  <option value="">Seleccionar usuario</option>
                  {assignmentOptions.map((user) => (
                    <option key={user.id} value={String(user.id)}>
                      {user.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const userId = Number(selectedAssigneeId);
                    if (userId > 0) onAssign(userId);
                    setAssigneeDraft(null);
                  }}
                  disabled={assigningThread || !selectedAssigneeId}
                  className="rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-input disabled:opacity-60"
                >
                  {assigningThread ? "Asignando..." : "Asignar"}
                </button>
              </div>
            )}
            {canRelease && (
              <button
                type="button"
                onClick={onRelease}
                disabled={releasingThread}
                className={s.contactSave}
              >
                {releasingThread ? "Liberando..." : "Liberar a cola"}
              </button>
            )}
            <select
              value={thread.threadStatus}
              onChange={(e) => void onThreadControlChange({ threadStatus: e.target.value })}
              disabled={savingThreadControl}
              className={s.contactInput}
              aria-label="Estado del hilo"
            >
              {threadStatusOptions.map((opt) => (
                <option key={opt} value={opt}>
                  Estado: {opt}
                </option>
              ))}
            </select>
            <select
              value={thread.attentionMode}
              onChange={(e) => void onThreadControlChange({ attentionMode: e.target.value })}
              disabled={savingThreadControl}
              className={s.contactInput}
              aria-label="Modo de atención"
            >
              {ATTENTION_MODE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  Modo: {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* ── Actor ── */}
      <div className="border-t border-border pt-3">
        {sectionHeader(<Bot size={13} />, "Actor", actorOpen, () => setActorOpen((v) => !v))}
        {actorOpen && (
          <div className="mt-2 space-y-2">
            <div className={s.contactInput}>Score: {thread.actorScore ?? "0"}</div>
            <div className={s.contactInput}>Lifecycle: {thread.actorLifecycleState ?? "SIN_ESTADO"}</div>
            <div className={s.contactInput}>
              Actualizado:{" "}
              {thread.actorLifecycleUpdatedAt ? formatRelativeTs(thread.actorLifecycleUpdatedAt) : "sin registro"}
            </div>
          </div>
        )}
      </div>

      {/* ── Contacto ── */}
      <div className="border-t border-border pt-3">
        {sectionHeader(<UserCircle size={13} />, "Contacto", contactOpen, () => setContactOpen((v) => !v))}
        {contactOpen && (
          <div className="mt-2 space-y-2">
            {(
              [
                ["displayName", "Nombre completo"],
                ["firstName", "Nombres"],
                ["lastName", "Apellidos"],
                ["rut", "RUT"],
                ["phone", "Teléfono"],
                ["email", "Email"],
                ["address", "Dirección"],
                ["city", "Ciudad"],
                ["comuna", "Comuna"],
                ["region", "Región"],
              ] as [keyof MetaInboxContactUpdate, string][]
            ).map(([field, placeholder]) => (
              <input
                key={field}
                value={(contactForm[field] as string) || ""}
                onChange={(e) => onContactFormChange({ [field]: e.target.value })}
                placeholder={placeholder}
                className={s.contactInput}
                aria-label={placeholder}
              />
            ))}
            <textarea
              value={contactForm.notes || ""}
              onChange={(e) => onContactFormChange({ notes: e.target.value })}
              placeholder="Notas"
              className={s.contactTextarea}
              aria-label="Notas"
            />
            <button type="button" onClick={onSaveContact} disabled={savingContact} className={s.contactSave}>
              <Save size={16} />
              Guardar contacto
            </button>
          </div>
        )}
      </div>

      {(mp?.title || mp?.itemUrl) && (
        <div className="rounded-lg border border-border bg-secondary p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Marketplace</p>
          {mp.imageUrl && (
            <img
              src={mp.imageUrl}
              alt={mp.title || "Artículo"}
              loading="lazy"
              className="mb-2 w-full rounded-md object-cover"
              style={{ maxHeight: 140 }}
            />
          )}
          {mp.title && <p className="text-sm font-semibold text-foreground">{mp.title}</p>}
          {mp.description && <p className="mt-0.5 text-xs text-muted-foreground">{mp.description}</p>}
          {mp.itemUrl && (
            <a
              href={mp.itemUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex items-center gap-1 text-xs text-primary hover:underline"
            >
              Ver artículo
            </a>
          )}
        </div>
      )}

      <SalesAnalysisPanel
        form={salesForm}
        saving={savingSales}
        saved={salesSaved}
        onChange={onSalesChange}
        onToggleTag={handleToggleTag}
        onSave={onSaveSales}
      />

      <StageControlPanel
        sessionId={thread.sessionId}
        stageActual={thread.threadStage ?? "inicio"}
        leadResult={salesForm.result}
      />

      <CopysPlanesPanel />
    </aside>
  );
};
