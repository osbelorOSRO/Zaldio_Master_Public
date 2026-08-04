import { CirclePlus } from "lucide-react";
import type { CommissionPointTier, UpsertCommissionPointTierDto } from "../types/commissionPointTier";
import { TierEditRow, type TierFormState } from "./TierEditRow";
import { money } from "./shared";

type PointTiersSectionProps = {
  tiers: CommissionPointTier[];
  editingTierId: number | null;
  tierForm: TierFormState;
  tierSaving: boolean;
  onAdd: () => void;
  onEdit: (tier: CommissionPointTier) => void;
  onChange: <K extends keyof UpsertCommissionPointTierDto>(k: K, v: UpsertCommissionPointTierDto[K]) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: (tier: CommissionPointTier) => void;
};

export function PointTiersSection({
  tiers,
  editingTierId,
  tierForm,
  tierSaving,
  onAdd,
  onEdit,
  onChange,
  onSave,
  onCancel,
  onDelete,
}: PointTiersSectionProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Reglas de bono móvil por puntos</h2>
          <p className="text-sm text-muted-foreground">Tramos activos sin solapamiento. El backend valida incrementos de 0.25 y rangos consistentes.</p>
        </div>
        <button type="button" onClick={onAdd} disabled={editingTierId !== null} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input disabled:opacity-50">
          <CirclePlus size={16} /> Agregar tramo
        </button>
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="min-w-[760px] w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-3 pr-4">Tramo</th>
              <th className="py-3 pr-4">Mínimo</th>
              <th className="py-3 pr-4">Máximo</th>
              <th className="py-3 pr-4">Bono</th>
              <th className="py-3 pr-4">Estado</th>
              <th className="py-3 pr-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {editingTierId === 0 && <TierEditRow form={tierForm} saving={tierSaving} onChange={onChange} onSave={onSave} onCancel={onCancel} />}
            {tiers.map((tier) =>
              editingTierId === tier.id ? (
                <TierEditRow key={tier.id} form={tierForm} saving={tierSaving} onChange={onChange} onSave={onSave} onCancel={onCancel} />
              ) : (
                <tr key={tier.id} className="border-b border-border/70">
                  <td className="py-3 pr-4 font-semibold">{tier.label}</td>
                  <td className="py-3 pr-4">{tier.min_points.toFixed(2)}</td>
                  <td className="py-3 pr-4">{tier.max_points !== null ? tier.max_points.toFixed(2) : "Sin límite"}</td>
                  <td className="py-3 pr-4">{money(tier.bonus_amount)}</td>
                  <td className="py-3 pr-4">{tier.active ? "Activo" : "Inactivo"}</td>
                  <td className="py-3 pr-4 text-right">
                    <div className="inline-flex gap-2">
                      <button type="button" onClick={() => onEdit(tier)} className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">Editar</button>
                      <button type="button" onClick={() => onDelete(tier)} className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive">Eliminar</button>
                    </div>
                  </td>
                </tr>
              )
            )}
            {tiers.length === 0 && editingTierId !== 0 && (
              <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">No hay tramos configurados.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
