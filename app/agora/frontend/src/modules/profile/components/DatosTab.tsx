import { useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { updateMe, type MeProfile } from "@/services/profileService";
import { DATOS_TAB_ROWS, inpSm, subtlePrimaryAction } from "../shared";

export function DatosTab({ profile }: { profile: MeProfile }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    nombre: profile.nombre ?? "",
    apellido: profile.apellido ?? "",
    email: profile.email ?? "",
    telefono: profile.telefono ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      await updateMe(form);
      setSaved(true);
      setEditing(false);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const rows = DATOS_TAB_ROWS;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Información personal</p>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="flex items-center gap-1 text-xs text-primary hover:text-primary/70 transition-colors">
            <Pencil size={12} /> Editar
          </button>
        )}
        {editing && (
          <div className="flex items-center gap-2">
            <button aria-label="Cancelar edición del perfil" type="button" onClick={() => setEditing(false)} className="text-muted-foreground hover:text-foreground"><X size={15} /></button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className={subtlePrimaryAction}
            >
              <Check size={12} /> {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="grid grid-cols-[auto_1fr] divide-y divide-border">
          {/* username — siempre read-only */}
          <div className="contents">
            <div className="px-4 py-3 text-xs font-medium text-muted-foreground bg-muted">Usuario</div>
            <div className="px-4 py-3 text-sm text-foreground font-mono">{profile.username}</div>
          </div>
          <div className="contents">
            <div className="px-4 py-3 text-xs font-medium text-muted-foreground bg-muted">Rol</div>
            <div className="px-4 py-3 text-sm text-primary font-bold capitalize">{profile.rol ?? "—"}</div>
          </div>
          {rows.map(({ label, key }) => (
            <div key={key} className="contents">
              <div className="px-4 py-3 text-xs font-medium text-muted-foreground bg-muted">{label}</div>
              <div className="px-4 py-2.5">
                {editing ? (
                  <input
                    className={inpSm + " w-full"}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    placeholder={`Ingresa ${label.toLowerCase()}`}
                    aria-label={label}
                  />
                ) : (
                  <span className="text-sm text-foreground">{form[key] || <span className="text-muted-foreground">—</span>}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}
      {saved && <p className="text-xs text-primary">Datos actualizados correctamente.</p>}
    </div>
  );
}
