import { useEffect, useRef, useState, type ReactElement } from "react";
import { CirclePlus, Save, Trash2, Pencil } from "lucide-react";
import { obtenerRoles, crearRol, actualizarRol } from "@/modules/tenant/settings/access/services/rolService";
import { obtenerPermisos } from "@/modules/tenant/settings/access/services/permisoService";
import type { Rol } from "@/modules/tenant/settings/access/types/rol";
import type { Permiso } from "@/modules/tenant/settings/access/types/permiso";

type DatosRolEditado = { nombre: string; permisos: number[] };

const INPUT_CLS = "w-full bg-transparent border border-border rounded px-2 py-0.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

export default function Roles() {
  const [roles, setRoles] = useState<Rol[]>([]);
  const [permisos, setPermisos] = useState<Permiso[]>([]);
  const [editados, setEditados] = useState<Record<number, DatosRolEditado>>({});
  const [filaEditandoId, setFilaEditandoId] = useState<number | null>(null);
  const tempIdRef = useRef(-1);

  useEffect(() => {
    const cargar = async () => {
      const [r, p] = await Promise.all([obtenerRoles(), obtenerPermisos()]);
      setRoles(r);
      setPermisos(p);
    };
    cargar();
  }, []);

  const manejarCambio = (id: number, campo: keyof DatosRolEditado, valor: DatosRolEditado[keyof DatosRolEditado]) => {
    const actual = editados[id] || {
      nombre: roles.find((r) => r.id === id)?.nombre || "",
      permisos: roles.find((r) => r.id === id)?.permisos || [],
    };
    setEditados((prev) => ({ ...prev, [id]: { ...actual, [campo]: valor } }));
  };

  const togglePermiso = (id: number, permisoId: number) => {
    const actuales = editados[id]?.permisos ?? roles.find((r) => r.id === id)?.permisos ?? [];
    const nuevos = actuales.includes(permisoId)
      ? actuales.filter((p) => p !== permisoId)
      : [...actuales, permisoId];
    manejarCambio(id, "permisos", nuevos);
  };

  const guardar = async (id: number) => {
    const datos = editados[id];
    if (!datos) return;
    try {
      if (id < 0) {
        await crearRol(datos);
        setRoles(await obtenerRoles());
      } else {
        const actualizado = await actualizarRol(id, datos);
        setRoles((prev) => prev.map((r) => (r.id === id ? actualizado : r)));
      }
      setEditados((prev) => { const c = { ...prev }; delete c[id]; return c; });
      setFilaEditandoId(null);
    } catch (err) {
      console.error("Error al guardar rol:", err);
    }
  };

  const agregar = () => {
    const id = tempIdRef.current;
    const nuevo: Rol = { id, nombre: "", permisos: [], creado_en: "", actualizado_en: "", creado_por_username: null, actualizado_por_username: null };
    setRoles((prev) => [nuevo, ...prev]);
    setEditados((prev) => ({ ...prev, [id]: { nombre: "", permisos: [] } }));
    setFilaEditandoId(id);
    tempIdRef.current = id - 1;
  };

  const cancelarNuevo = (id: number) => {
    setRoles((prev) => prev.filter((r) => r.id !== id));
    setEditados((prev) => { const c = { ...prev }; delete c[id]; return c; });
    setFilaEditandoId(null);
  };

  return (
    <section className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Roles</h1>
          <p className="mt-2 text-sm text-muted-foreground">Permisos agrupados por rol. Cada usuario hereda los permisos del rol asignado.</p>
        </div>
        <button
          type="button"
          onClick={agregar}
          className="flex items-center gap-2 rounded-xl border border-border bg-muted px-4 py-2 text-sm font-medium text-muted-foreground transition hover:bg-card hover:text-foreground"
        >
          <CirclePlus size={15} />
          Agregar
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border scrollbar-custom">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Nombre</th>
              <th className="px-4 py-3">Permisos</th>
              <th className="px-4 py-3">Creado por</th>
              <th className="px-4 py-3">Actualizado por</th>
              <th className="px-4 py-3" aria-label="Acciones"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {roles.map((rol) => {
              const editando = filaEditandoId === rol.id;
              const permisosActuales = editados[rol.id]?.permisos ?? rol.permisos;
              const nombreActual = editados[rol.id]?.nombre ?? rol.nombre;

              return (
                <tr key={rol.id} className="transition hover:bg-muted">
                  <td className="px-4 py-3 text-muted-foreground">{rol.id > 0 ? rol.id : "—"}</td>

                  <td className="px-4 py-3">
                    {editando ? (
                      <input aria-label="Nombre del rol" className={INPUT_CLS} value={nombreActual} onChange={(e) => manejarCambio(rol.id, "nombre", e.target.value)} />
                    ) : (
                      <span className="font-medium text-foreground">{rol.nombre}</span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    {editando ? (
                      <div className="flex flex-col gap-1 max-h-32 overflow-y-auto pr-1 scrollbar-custom">
                        {(() => {
                          const permisosActualesSet = new Set(permisosActuales);
                          return permisos.map((p) => (
                            <label key={p.id} className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                className="accent-primary w-4 h-4 shrink-0"
                                checked={permisosActualesSet.has(p.id)}
                                onChange={() => togglePermiso(rol.id, p.id)}
                              />
                              <span className="text-sm text-foreground">{p.nombre}</span>
                            </label>
                          ));
                        })()}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {(() => {
                          const rolPermisosSet = new Set(rol.permisos);
                          return permisos.reduce<ReactElement[]>((acc, p) => {
                            if (rolPermisosSet.has(p.id)) {
                              acc.push(
                                <span key={p.id} className="rounded-full bg-card px-2 py-0.5 text-xs text-muted-foreground">
                                  {p.nombre}
                                </span>,
                              );
                            }
                            return acc;
                          }, []);
                        })()}
                        {rol.permisos.length === 0 && <span className="text-xs text-muted-foreground">Sin permisos</span>}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 text-xs text-muted-foreground">{rol.creado_por_username ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{rol.actualizado_por_username ?? "—"}</td>

                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {editando ? (
                        <>
                          <button type="button" onClick={() => guardar(rol.id)} title="Guardar" aria-label="Guardar" className="text-muted-foreground hover:text-foreground transition"><Save size={16} /></button>
                          {rol.id < 0 && (
                            <button type="button" onClick={() => cancelarNuevo(rol.id)} title="Cancelar" aria-label="Cancelar" className="text-muted-foreground hover:text-muted-foreground transition"><Trash2 size={16} /></button>
                          )}
                        </>
                      ) : (
                        <button type="button" onClick={() => setFilaEditandoId(rol.id)} title="Editar" aria-label="Editar" className="text-muted-foreground hover:text-foreground transition"><Pencil size={15} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground">Total: {roles.length} rol{roles.length !== 1 ? "es" : ""}</p>
    </section>
  );
}
