import { useEffect, useMemo, useState } from "react";
import {
  obtenerUsuarios,
  actualizarUsuario,
  adminResetPassword,
  adminReset2FA,
  desbloquearUsuario,
  regenerarInvitacion,
  cancelarPreregistro,
} from "@/modules/tenant/settings/access/services/usuarioService";
import { preregistrarUsuario } from "@/modules/tenant/settings/access/services/authService";
import { obtenerRoles } from "@/modules/tenant/settings/access/services/rolService";
import type { Usuario, EstadoUsuario } from "@/modules/tenant/settings/access/types/usuario";
import type { Rol } from "@/modules/tenant/settings/access/types/rol";
import { Pencil, Save, Trash2, CirclePlus, KeyRound, Smartphone, Unlock, UserX, RefreshCw, Copy, Check, Search } from "lucide-react";
import { useColumnVisibility } from "@/hooks/useColumnVisibility";
import { ColumnPicker } from "@/components/ColumnPicker";

// Gestión de los usuarios PROPIOS de master (superadmin/operador de la
// plataforma) — distinto de "Usuarios" del hub (que administra usuarios de
// un tenant específico). Mismos servicios que la página de tenant: usan
// env.apiUrl, que en este bundle ya resuelve a backend_master en runtime.
// Sin acceso a números de WhatsApp: ese concepto no aplica a master.

const ESTADO_CONFIG: Record<EstadoUsuario, { label: string; color: string }> = {
  activo:               { label: "Activo",              color: "text-foreground" },
  preregistrado:        { label: "Pendiente registro",  color: "text-foreground"  },
  invitacion_expirada:  { label: "Invitación expirada", color: "text-foreground"  },
  sin_invitacion:       { label: "Sin invitación",      color: "text-muted-foreground" },
  bloqueado:            { label: "Bloqueado",           color: "text-foreground"     },
  reset_contraseña:     { label: "Reset contraseña",   color: "text-foreground"    },
  reset_2fa:            { label: "Reset 2FA",           color: "text-foreground"  },
};

const INPUT_CLS = "w-full min-w-[80px] bg-transparent border border-border rounded px-2 py-0.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";
const SELECT_CLS = "bg-background border border-border rounded px-2 py-0.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

interface ModalToken { titulo: string; token: string; expira: string; }

const COLUMNS = [
  { key: "id",          label: "ID",          locked: false },
  { key: "username",    label: "Username",    locked: true },
  { key: "nombre",      label: "Nombre",      locked: false },
  { key: "apellido",    label: "Apellido",    locked: false },
  { key: "email",       label: "Email",       locked: false },
  { key: "rol",         label: "Rol",         locked: false },
  { key: "creado_por",  label: "Creado por",  locked: false },
  { key: "estado",      label: "Estado",      locked: false },
  { key: "acciones",    label: "Acciones",    locked: true },
] as const;
type ColKey = (typeof COLUMNS)[number]["key"];

const DEFAULT_COLS: Record<ColKey, boolean> = {
  id: true, username: true, nombre: true, apellido: true,
  email: true, rol: true, creado_por: false, estado: true, acciones: true,
};

const estaPreregistrado = (u: Usuario) => ["preregistrado", "invitacion_expirada", "sin_invitacion"].includes(u.estado);

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const hasText = (text: string, query: string) => text.includes(query);

export default function MasterPlatformUsersPage() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [roles, setRoles] = useState<Rol[]>([]);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Usuario>>({});
  const [modal, setModal] = useState<ModalToken | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [search, setSearch] = useState("");

  const { vis, colVisible, toggleCol, resetCols, showPicker, setShowPicker, pickerRef } =
    useColumnVisibility<ColKey>("cols_master_usuarios_v1", DEFAULT_COLS);

  useEffect(() => { cargar(); }, []);

  const cargar = async () => {
    const [u, r] = await Promise.all([obtenerUsuarios(), obtenerRoles()]);
    setUsuarios(u);
    setRoles(r);
  };

  const handleEdit   = (u: Usuario) => { setEditandoId(u.id); setForm(u); };
  const handleCancel = () => { setEditandoId(null); setForm({}); };
  const handleChange = (campo: keyof Usuario, valor: Usuario[keyof Usuario]) => setForm({ ...form, [campo]: valor });

  const handleGuardar = async () => {
    if (!form.username || !form.rol?.id) return;
    if (editandoId === 0) {
      const res = await preregistrarUsuario(form.username, form.rol.id);
      setModal({ titulo: "Código de invitación", token: res.invitationToken, expira: new Date(res.expiresAt).toLocaleString() });
    } else if (typeof editandoId === "number") {
      await actualizarUsuario(editandoId, { nombre: form.nombre, apellido: form.apellido, email: form.email, rol: form.rol });
    }
    await cargar();
    setEditandoId(null);
    setForm({});
  };

  const handleAgregar = () => {
    const nuevo: Usuario = { id: 0, username: "", nombre: "", apellido: "", run: "", telefono: "", email: "", creado_en: "", actualizado_en: "", creado_por_username: "", actualizado_por_username: "", rol: null, estado: "sin_invitacion" };
    setUsuarios([...usuarios, nuevo]);
    setEditandoId(0);
    setForm(nuevo);
  };

  const accionResetPassword       = async (id: number) => { const res = await adminResetPassword(id);       setModal({ titulo: "Código de reset de contraseña", token: res.resetToken,      expira: new Date(res.expiresAt).toLocaleString() }); };
  const accionReset2FA            = async (id: number) => { const res = await adminReset2FA(id);            setModal({ titulo: "Código de reset 2FA",           token: res.bypassToken,     expira: new Date(res.expiresAt).toLocaleString() }); };
  const accionDesbloquear         = async (id: number) => { await desbloquearUsuario(id); await cargar(); };
  const accionRegenerarInvitacion = async (id: number) => { const res = await regenerarInvitacion(id);      setModal({ titulo: "Nuevo código de invitación",    token: res.invitationToken, expira: new Date(res.expiresAt).toLocaleString() }); await cargar(); };
  const accionCancelarPreregistro = async (id: number) => { if (!confirm("¿Cancelar el preregistro de este usuario?")) return; await cancelarPreregistro(id); await cargar(); };

  const copiarToken = () => {
    if (!modal) return;
    navigator.clipboard.writeText(modal.token);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  const filteredUsuarios = useMemo(() => {
    const q = norm(search.trim());
    if (!q) return usuarios;
    return usuarios.filter(
      (u) =>
        hasText(norm(u.username ?? ""), q) ||
        hasText(norm(u.nombre ?? ""), q) ||
        hasText(norm(u.apellido ?? ""), q) ||
        hasText(norm(u.email ?? ""), q),
    );
  }, [usuarios, search]);

  return (
    <section className="space-y-6">
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-2xl space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.22em] text-primary">{modal.titulo}</h3>
            <p className="text-xs text-muted-foreground">Comparte este código con el usuario. Expira el {modal.expira}.</p>
            <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
              <span className="font-mono text-lg font-bold tracking-widest text-foreground flex-1">{modal.token}</span>
              <button aria-label="Copiar código" type="button" onClick={copiarToken} className="text-muted-foreground hover:text-primary transition-colors" title="Copiar código">
                {copiado ? <Check size={18} className="text-foreground" /> : <Copy size={18} />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">Este código se muestra una sola vez. No se puede recuperar después de cerrar esta ventana.</p>
            <div className="flex justify-end pt-1">
              <button type="button" onClick={() => { setModal(null); setCopiado(false); }} className="rounded-xl border border-border bg-input px-4 py-1.5 text-sm font-bold text-foreground hover:border-primary hover:text-primary transition">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Usuarios de master</h1>
          <p className="mt-2 text-sm text-muted-foreground">Superadmins y operadores de la plataforma (no de un tenant).</p>
        </div>
        <button
          type="button"
          onClick={handleAgregar}
          className="flex items-center gap-2 rounded-xl border border-border bg-muted px-4 py-2 text-sm font-medium text-muted-foreground transition hover:bg-muted/80 hover:text-foreground"
        >
          <CirclePlus size={15} />
          Agregar
        </button>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar usuario..."
            aria-label="Buscar usuario"
            className="h-9 w-full rounded-lg border border-border bg-input pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-border transition"
          />
        </div>
        <ColumnPicker
          columns={COLUMNS}
          colVisible={colVisible}
          showPicker={showPicker}
          pickerRef={pickerRef}
          onToggle={toggleCol}
          onReset={resetCols}
          onTogglePicker={() => setShowPicker(!showPicker)}
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card scrollbar-custom">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {vis("id")         && <th className="px-4 py-3">ID</th>}
              {vis("username")   && <th className="px-4 py-3">Username</th>}
              {vis("nombre")     && <th className="px-4 py-3">Nombre</th>}
              {vis("apellido")   && <th className="px-4 py-3">Apellido</th>}
              {vis("email")      && <th className="px-4 py-3">Email</th>}
              {vis("rol")        && <th className="px-4 py-3">Rol</th>}
              {vis("creado_por") && <th className="px-4 py-3">Creado por</th>}
              {vis("estado")     && <th className="px-4 py-3">Estado</th>}
              {vis("acciones")   && <th className="px-4 py-3" aria-label="Acciones"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredUsuarios.map((usuario) => (
              <tr key={usuario.id} className="transition hover:bg-muted/30">
                {vis("id") && (
                  <td className="px-4 py-3 text-muted-foreground">{usuario.id || "—"}</td>
                )}

                {vis("username") && (
                  <td className="px-4 py-3">
                    {editandoId === usuario.id
                      ? <input aria-label="Username" className={INPUT_CLS} value={form.username || ""} onChange={(e) => handleChange("username", e.target.value)} disabled={usuario.id !== 0} />
                      : <span className="font-medium text-foreground">{usuario.username}</span>}
                  </td>
                )}

                {vis("nombre") && (
                  <td className="px-4 py-3">
                    {editandoId === usuario.id
                      ? <input aria-label="Nombre" className={INPUT_CLS} value={form.nombre || ""} onChange={(e) => handleChange("nombre", e.target.value)} />
                      : <span className="text-foreground">{usuario.nombre}</span>}
                  </td>
                )}

                {vis("apellido") && (
                  <td className="px-4 py-3">
                    {editandoId === usuario.id
                      ? <input aria-label="Apellido" className={INPUT_CLS} value={form.apellido || ""} onChange={(e) => handleChange("apellido", e.target.value)} />
                      : <span className="text-foreground">{usuario.apellido}</span>}
                  </td>
                )}

                {vis("email") && (
                  <td className="px-4 py-3">
                    {editandoId === usuario.id
                      ? <input aria-label="Email" className={INPUT_CLS} value={form.email || ""} onChange={(e) => handleChange("email", e.target.value)} />
                      : <span className="text-muted-foreground">{usuario.email}</span>}
                  </td>
                )}

                {vis("rol") && (
                  <td className="px-4 py-3">
                    {editandoId === usuario.id ? (
                      <select aria-label="Seleccionar rol del usuario" className={SELECT_CLS} value={form.rol?.id || ""} onChange={(e) => { const id = parseInt(e.target.value); const rol = roles.find((r) => r.id === id) || null; handleChange("rol", rol); }}>
                        <option value="">Seleccionar</option>
                        {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                      </select>
                    ) : (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        {usuario.rol?.nombre ?? "—"}
                      </span>
                    )}
                  </td>
                )}

                {vis("creado_por") && (
                  <td className="px-4 py-3 text-xs text-muted-foreground">{usuario.creado_por_username || "—"}</td>
                )}

                {vis("estado") && (
                  <td className="px-4 py-3">
                    {usuario.estado ? (
                      <span className={`text-xs font-semibold ${ESTADO_CONFIG[usuario.estado]?.color ?? "text-muted-foreground"}`}>
                        {ESTADO_CONFIG[usuario.estado]?.label ?? usuario.estado}
                      </span>
                    ) : "—"}
                  </td>
                )}

                {vis("acciones") && (
                  <td className="px-4 py-3">
                    {editandoId === usuario.id ? (
                      <div className="flex items-center gap-2">
                        <button aria-label="Guardar" type="button" onClick={handleGuardar} title="Guardar" className="text-muted-foreground hover:text-foreground transition"><Save size={16} /></button>
                        <button aria-label="Cancelar" type="button" onClick={handleCancel}  title="Cancelar" className="text-muted-foreground hover:text-foreground transition"><Trash2 size={16} /></button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => handleEdit(usuario)} title="Editar" aria-label="Editar" className="text-muted-foreground hover:text-foreground transition"><Pencil size={15} /></button>
                        {estaPreregistrado(usuario) ? (
                          <>
                            <button type="button" onClick={() => accionRegenerarInvitacion(usuario.id)} title="Regenerar invitación" aria-label="Regenerar invitación" className="text-muted-foreground hover:text-foreground transition"><RefreshCw size={15} /></button>
                            <button type="button" onClick={() => accionCancelarPreregistro(usuario.id)} title="Cancelar preregistro" aria-label="Cancelar preregistro"  className="text-muted-foreground hover:text-destructive transition"><UserX size={15} /></button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => accionResetPassword(usuario.id)} title="Resetear contraseña" aria-label="Resetear contraseña"     className="text-muted-foreground hover:text-foreground transition"><KeyRound size={15} /></button>
                            <button type="button" onClick={() => accionReset2FA(usuario.id)}      title="Resetear autenticador 2FA" aria-label="Resetear autenticador 2FA" className="text-muted-foreground hover:text-foreground transition"><Smartphone size={15} /></button>
                            {usuario.estado === "bloqueado" && (
                              <button type="button" onClick={() => accionDesbloquear(usuario.id)} title="Desbloquear cuenta" aria-label="Desbloquear cuenta" className="text-muted-foreground hover:text-foreground transition"><Unlock size={15} /></button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground">Total: {usuarios.length} usuario{usuarios.length !== 1 ? "s" : ""}</p>
    </section>
  );
}
