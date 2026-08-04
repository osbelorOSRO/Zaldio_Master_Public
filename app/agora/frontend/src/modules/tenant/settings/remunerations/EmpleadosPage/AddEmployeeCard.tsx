import { UserPlus } from "lucide-react";
import type { Usuario } from "@/modules/tenant/settings/access/types/usuario";
import { displayUser, SELECT_CLS } from "./shared";

interface AddEmployeeCardProps {
  availableUsers: Usuario[];
  selectedUserId: number | "";
  onSelectedUserIdChange: (userId: number | "") => void;
  onCreate: () => void;
}

export function AddEmployeeCard({ availableUsers, selectedUserId, onSelectedUserIdChange, onCreate }: AddEmployeeCardProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">Agregar colaborador</h2>
      <p className="mt-1 text-sm text-muted-foreground">Selecciona un usuario activo y conviértelo en colaborador remunerable.</p>
      <div className="mt-4 space-y-3">
        <select
          aria-label="Seleccionar usuario activo"
          className={SELECT_CLS}
          value={selectedUserId}
          onChange={(e) => onSelectedUserIdChange(e.target.value ? Number(e.target.value) : "")}
        >
          <option value="">Seleccionar usuario activo</option>
          {availableUsers.map((u) => (
            <option key={u.id} value={u.id}>{displayUser(u)} · {u.username}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={onCreate}
          disabled={!selectedUserId}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          <UserPlus size={16} /> Crear perfil laboral
        </button>
      </div>
    </div>
  );
}
