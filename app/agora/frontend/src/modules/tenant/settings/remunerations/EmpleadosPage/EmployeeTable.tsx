import { Search, Trash2 } from "lucide-react";
import type { EmployeeProfile } from "../types/employeeProfile";
import { displayUser, formatCLP, INPUT_CLS, modalityLabels, roleLabels, statusLabels } from "./shared";

interface EmployeeTableProps {
  totalProfiles: number;
  filteredProfiles: EmployeeProfile[];
  loading: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  onEdit: (profile: EmployeeProfile) => void;
  onDelete: (profile: EmployeeProfile) => void;
}

export function EmployeeTable({ totalProfiles, filteredProfiles, loading, search, onSearchChange, onEdit, onDelete }: EmployeeTableProps) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Perfiles laborales</h2>
          <p className="text-sm text-muted-foreground">{totalProfiles} colaboradores configurados.</p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input className={`${INPUT_CLS} pl-9`} value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Buscar colaborador" aria-label="Buscar colaborador" />
        </div>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Cargando colaboradores...</p>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="min-w-[900px] w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-3 pr-4">Colaborador</th>
                <th className="py-3 pr-4">Rol</th>
                <th className="py-3 pr-4">Estado</th>
                <th className="py-3 pr-4">Modalidad</th>
                <th className="py-3 pr-4">Horas</th>
                <th className="py-3 pr-4">Sueldo base</th>
                <th className="py-3 pr-4">Supervisor</th>
                <th className="py-3 pr-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredProfiles.map((profile) => (
                <tr key={profile.id} className="border-b border-border/70">
                  <td className="py-3 pr-4">
                    <button type="button" onClick={() => onEdit(profile)} className="text-left">
                      <span className="block font-semibold">{displayUser(profile.user)}</span>
                      <span className="text-xs text-muted-foreground">{profile.user.run ?? profile.user.username}</span>
                    </button>
                  </td>
                  <td className="py-3 pr-4">{roleLabels[profile.role_type]}</td>
                  <td className="py-3 pr-4">{statusLabels[profile.status]}</td>
                  <td className="py-3 pr-4">{modalityLabels[profile.payment_modality]}</td>
                  <td className="py-3 pr-4">{profile.weekly_hours}</td>
                  <td className="py-3 pr-4">{formatCLP(profile.base_salary)}</td>
                  <td className="py-3 pr-4">{profile.supervisor ? displayUser(profile.supervisor) : "—"}</td>
                  <td className="py-3 pr-4 text-right">
                    <button type="button" onClick={() => onDelete(profile)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive">
                      <Trash2 size={14} /> Quitar
                    </button>
                  </td>
                </tr>
              ))}
              {filteredProfiles.length === 0 && (
                <tr><td colSpan={8} className="py-10 text-center text-muted-foreground">{search ? "Sin resultados." : "No hay colaboradores configurados."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
