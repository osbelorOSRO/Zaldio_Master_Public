import { Pencil, Save, Trash2, KeyRound, Smartphone, Unlock, UserX, RefreshCw, Phone } from "lucide-react";
import type { Usuario } from "@/modules/tenant/settings/access/types/usuario";
import type { Rol } from "@/modules/tenant/settings/access/types/rol";
import { ESTADO_CONFIG, INPUT_CLS, SELECT_CLS, estaPreregistrado, type ColKey } from "./helpers";

interface Props {
  usuarios: Usuario[];
  roles: Rol[];
  vis: (key: ColKey) => boolean;
  editandoId: number | null;
  form: Partial<Usuario>;
  onEdit: (u: Usuario) => void;
  onCancel: () => void;
  onChange: (campo: keyof Usuario, valor: Usuario[keyof Usuario]) => void;
  onGuardar: () => void;
  onResetPassword: (id: number) => void;
  onReset2FA: (id: number) => void;
  onDesbloquear: (id: number) => void;
  onRegenerarInvitacion: (id: number) => void;
  onCancelarPreregistro: (id: number) => void;
  onAbrirPhoneAccess: (usuario: Usuario) => void;
}

export function UsuariosTable({
  usuarios, roles, vis, editandoId, form, onEdit, onCancel, onChange, onGuardar,
  onResetPassword, onReset2FA, onDesbloquear, onRegenerarInvitacion, onCancelarPreregistro, onAbrirPhoneAccess,
}: Props) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card scrollbar-custom">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {vis("id")         && <th className="px-4 py-3">ID</th>}
            {vis("username")   && <th className="px-4 py-3">Username</th>}
            {vis("nombre")     && <th className="px-4 py-3">Nombre</th>}
            {vis("apellido")   && <th className="px-4 py-3">Apellido</th>}
            {vis("run")        && <th className="px-4 py-3">RUN</th>}
            {vis("telefono")   && <th className="px-4 py-3">Teléfono</th>}
            {vis("email")      && <th className="px-4 py-3">Email</th>}
            {vis("rol")        && <th className="px-4 py-3">Rol</th>}
            {vis("creado_por") && <th className="px-4 py-3">Creado por</th>}
            {vis("estado")     && <th className="px-4 py-3">Estado</th>}
            {vis("acciones")   && <th className="px-4 py-3">Acciones</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {usuarios.map((usuario) => (
            <tr key={usuario.id} className="transition hover:bg-muted/30">
              {vis("id") && (
                <td className="px-4 py-3 text-muted-foreground">{usuario.id || "—"}</td>
              )}

              {vis("username") && (
                <td className="px-4 py-3">
                  {editandoId === usuario.id
                    ? <input className={INPUT_CLS} value={form.username || ""} onChange={(e) => onChange("username", e.target.value)} disabled={usuario.id !== 0} aria-label="Nombre de usuario" />
                    : <span className="font-medium text-foreground">{usuario.username}</span>}
                </td>
              )}

              {vis("nombre") && (
                <td className="px-4 py-3">
                  {editandoId === usuario.id
                    ? <input className={INPUT_CLS} value={form.nombre || ""} onChange={(e) => onChange("nombre", e.target.value)} aria-label="Nombre" />
                    : <span className="text-foreground">{usuario.nombre}</span>}
                </td>
              )}

              {vis("apellido") && (
                <td className="px-4 py-3">
                  {editandoId === usuario.id
                    ? <input className={INPUT_CLS} value={form.apellido || ""} onChange={(e) => onChange("apellido", e.target.value)} aria-label="Apellido" />
                    : <span className="text-foreground">{usuario.apellido}</span>}
                </td>
              )}

              {vis("run") && (
                <td className="px-4 py-3">
                  {editandoId === usuario.id
                    ? <input className={INPUT_CLS} value={form.run || ""} onChange={(e) => onChange("run", e.target.value)} aria-label="RUN" />
                    : <span className="font-mono text-xs text-muted-foreground">{usuario.run}</span>}
                </td>
              )}

              {vis("telefono") && (
                <td className="px-4 py-3">
                  {editandoId === usuario.id
                    ? <input className={INPUT_CLS} value={form.telefono || ""} onChange={(e) => onChange("telefono", e.target.value)} aria-label="Teléfono" />
                    : <span className="text-muted-foreground">{usuario.telefono}</span>}
                </td>
              )}

              {vis("email") && (
                <td className="px-4 py-3">
                  {editandoId === usuario.id
                    ? <input className={INPUT_CLS} value={form.email || ""} onChange={(e) => onChange("email", e.target.value)} aria-label="Email" />
                    : <span className="text-muted-foreground">{usuario.email}</span>}
                </td>
              )}

              {vis("rol") && (
                <td className="px-4 py-3">
                  {editandoId === usuario.id ? (
                    <select aria-label="Seleccionar rol del usuario" className={SELECT_CLS} value={form.rol?.id || ""} onChange={(e) => { const id = parseInt(e.target.value); const rol = roles.find((r) => r.id === id) || null; onChange("rol", rol); }}>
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
                      <button aria-label="Guardar" type="button" onClick={onGuardar} title="Guardar" className="text-muted-foreground hover:text-foreground transition"><Save size={16} /></button>
                      <button aria-label="Cancelar" type="button" onClick={onCancel}  title="Cancelar" className="text-muted-foreground hover:text-foreground transition"><Trash2 size={16} /></button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => onEdit(usuario)} title="Editar" aria-label="Editar" className="text-muted-foreground hover:text-foreground transition"><Pencil size={15} /></button>
                      {estaPreregistrado(usuario) ? (
                        <>
                          <button type="button" onClick={() => onRegenerarInvitacion(usuario.id)} title="Regenerar invitación" aria-label="Regenerar invitación" className="text-muted-foreground hover:text-foreground transition"><RefreshCw size={15} /></button>
                          <button type="button" onClick={() => onCancelarPreregistro(usuario.id)} title="Cancelar preregistro" aria-label="Cancelar preregistro"  className="text-muted-foreground hover:text-destructive transition"><UserX size={15} /></button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => onResetPassword(usuario.id)} title="Resetear contraseña" aria-label="Resetear contraseña"     className="text-muted-foreground hover:text-foreground transition"><KeyRound size={15} /></button>
                          <button type="button" onClick={() => onReset2FA(usuario.id)}      title="Resetear autenticador 2FA" aria-label="Resetear autenticador 2FA" className="text-muted-foreground hover:text-foreground transition"><Smartphone size={15} /></button>
                          <button type="button" onClick={() => onAbrirPhoneAccess(usuario)}   title="Números permitidos" aria-label="Números permitidos" className="text-muted-foreground hover:text-foreground transition"><Phone size={15} /></button>
                          {usuario.estado === "bloqueado" && (
                            <button type="button" onClick={() => onDesbloquear(usuario.id)} title="Desbloquear cuenta" aria-label="Desbloquear cuenta" className="text-muted-foreground hover:text-foreground transition"><Unlock size={15} /></button>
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
  );
}
