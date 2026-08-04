import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  importarFeriadosCsv,
  obtenerFeriados,
  obtenerResumenCalendarioMensual,
} from "./services/holidayCalendarService";
import {
  actualizarReglaDescuentoLegal,
  crearReglaDescuentoLegal,
  eliminarReglaDescuentoLegal,
  obtenerReglasDescuentosLegales,
} from "./services/commissionPackageService";
import {
  actualizarTramoPuntos,
  crearTramoPuntos,
  eliminarTramoPuntos,
  obtenerTramosPuntos,
} from "./services/commissionPointTierService";
import type { LegalDeductionRule, UpsertLegalDeductionRuleDto } from "./types/commissionPackage";
import type { CommissionPointTier, UpsertCommissionPointTierDto } from "./types/commissionPointTier";
import { RemunerationsTabs } from "./ConfiguracionRemuneracionesPage/RemunerationsTabs";
import { PointTiersSection } from "./ConfiguracionRemuneracionesPage/PointTiersSection";
import { LegalDeductionRulesSection } from "./ConfiguracionRemuneracionesPage/LegalDeductionRulesSection";
import { HolidayCalendarSection } from "./ConfiguracionRemuneracionesPage/HolidayCalendarSection";
import type { TierFormState } from "./ConfiguracionRemuneracionesPage/TierEditRow";

const defaultTier = (): TierFormState => ({
  label: "",
  min_points: 20,
  max_points: 24.75,
  bonus_amount: 0,
  active: true,
});

const defaultDeductionRule = (): UpsertLegalDeductionRuleDto => ({
  type: "AFP",
  provider_name: "",
  label: "",
  percentage: 0,
  fixed_amount: 0,
  taxable_base: "TAXABLE_GROSS",
  effective_from: `${new Date().getFullYear()}-01-01`,
  effective_to: null,
  active: true,
});

const configKeys = {
  pointTiers: () => ["remunerations", "point-tiers"] as const,
  deductionRules: () => ["remunerations", "legal-deduction-rules"] as const,
  holidays: (year: number) => ["remunerations", "holidays", year] as const,
  calendarSummary: (year: number, month: number) => ["remunerations", "calendar-summary", year, month] as const,
};

export default function ConfiguracionRemuneracionesPage() {
  const qc = useQueryClient();
  const now = new Date();
  const [actionError, setActionError] = useState<string | null>(null);

  // Tramos
  const [editingTierId, setEditingTierId] = useState<number | null>(null);
  const [tierForm, setTierForm] = useState(() => defaultTier());
  const [tierSaving, setTierSaving] = useState(false);

  // Reglas
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleForm, setRuleForm] = useState<UpsertLegalDeductionRuleDto>(() => defaultDeductionRule());
  const [ruleSaving, setRuleSaving] = useState(false);

  // Feriados
  const [holidayYear, setHolidayYear] = useState(() => now.getFullYear());
  const [holidayMonth, setHolidayMonth] = useState(now.getMonth() + 1);
  const [holidaySource, setHolidaySource] = useState("Calendario propio");
  const [holidayFileName, setHolidayFileName] = useState<string | null>(null);
  const [holidayCsv, setHolidayCsv] = useState("");
  const [holidayActionLoading, setHolidayActionLoading] = useState(false);

  const tiersQuery = useQuery({ queryKey: configKeys.pointTiers(), queryFn: obtenerTramosPuntos });
  const rulesQuery = useQuery({ queryKey: configKeys.deductionRules(), queryFn: obtenerReglasDescuentosLegales });
  const holidaysQuery = useQuery({
    queryKey: configKeys.holidays(holidayYear),
    queryFn: () => obtenerFeriados(holidayYear),
  });
  const summaryQuery = useQuery({
    queryKey: configKeys.calendarSummary(holidayYear, holidayMonth),
    queryFn: () => obtenerResumenCalendarioMensual(holidayYear, holidayMonth),
  });

  const pointTiers = tiersQuery.data ?? [];
  const deductionRules = rulesQuery.data ?? [];
  const holidays = holidaysQuery.data ?? [];
  const calendarSummary = summaryQuery.data ?? null;
  const loading = tiersQuery.isLoading || rulesQuery.isLoading || holidaysQuery.isLoading || summaryQuery.isLoading;
  const holidayLoading = holidayActionLoading || holidaysQuery.isFetching || summaryQuery.isFetching;

  const loadErrorObj = tiersQuery.error ?? rulesQuery.error ?? holidaysQuery.error ?? summaryQuery.error;
  const error = actionError ?? (loadErrorObj ? ((loadErrorObj as Error)?.message || "Error al cargar configuración.") : null);

  // ── Tramos ──
  const saveTier = async () => {
    setTierSaving(true);
    setActionError(null);
    try {
      if (editingTierId === 0) await crearTramoPuntos(tierForm);
      else if (editingTierId) await actualizarTramoPuntos(editingTierId, tierForm);
      await qc.invalidateQueries({ queryKey: configKeys.pointTiers() });
      setEditingTierId(null);
      setTierForm(defaultTier());
    } catch (e) { setActionError(e instanceof Error ? e.message : "Error al guardar tramo."); }
    finally { setTierSaving(false); }
  };

  const deleteTier = async (tier: CommissionPointTier) => {
    if (!confirm(`¿Eliminar el tramo "${tier.label}"?`)) return;
    await eliminarTramoPuntos(tier.id);
    await qc.invalidateQueries({ queryKey: configKeys.pointTiers() });
  };

  const addTier = () => { setEditingTierId(0); setTierForm(defaultTier()); };
  const editTier = (tier: CommissionPointTier) => {
    setEditingTierId(tier.id);
    setTierForm({ label: tier.label, min_points: tier.min_points, max_points: tier.max_points, bonus_amount: tier.bonus_amount, active: tier.active });
  };

  // ── Reglas ──
  const saveRule = async () => {
    setRuleSaving(true);
    setActionError(null);
    try {
      if (editingRuleId === 0) await crearReglaDescuentoLegal(ruleForm);
      else if (editingRuleId) await actualizarReglaDescuentoLegal(editingRuleId, ruleForm);
      await qc.invalidateQueries({ queryKey: configKeys.deductionRules() });
      setEditingRuleId(null);
      setRuleForm(defaultDeductionRule());
    } catch (e) { setActionError(e instanceof Error ? e.message : "Error al guardar regla."); }
    finally { setRuleSaving(false); }
  };

  const deleteRule = async (rule: LegalDeductionRule) => {
    if (!confirm(`¿Eliminar la regla "${rule.label}"?`)) return;
    await eliminarReglaDescuentoLegal(rule.id);
    await qc.invalidateQueries({ queryKey: configKeys.deductionRules() });
  };

  const addRule = () => { setEditingRuleId(0); setRuleForm(defaultDeductionRule()); };
  const editRule = (rule: LegalDeductionRule) => {
    setEditingRuleId(rule.id);
    setRuleForm({ type: rule.type, provider_name: rule.provider_name, label: rule.label, percentage: rule.percentage, fixed_amount: rule.fixed_amount, taxable_base: rule.taxable_base, effective_from: rule.effective_from, effective_to: rule.effective_to, active: rule.active });
  };

  // ── Feriados ──
  const invalidateHolidays = () => Promise.all([
    qc.invalidateQueries({ queryKey: configKeys.holidays(holidayYear) }),
    qc.invalidateQueries({ queryKey: configKeys.calendarSummary(holidayYear, holidayMonth) }),
  ]);

  const loadHolidays = async () => {
    setHolidayActionLoading(true);
    setActionError(null);
    try {
      await invalidateHolidays();
    } catch (e) { setActionError(e instanceof Error ? e.message : "Error al cargar feriados."); }
    finally { setHolidayActionLoading(false); }
  };

  const importHolidays = async () => {
    if (!holidayCsv.trim()) { setActionError("Selecciona un CSV antes de importar."); return; }
    if (!confirm(`¿Reemplazar todos los feriados del año ${holidayYear}?`)) return;
    setHolidayActionLoading(true);
    setActionError(null);
    try {
      await importarFeriadosCsv(holidayYear, holidayCsv, holidaySource);
      await invalidateHolidays();
      setHolidayCsv("");
      setHolidayFileName(null);
    } catch (e) { setActionError(e instanceof Error ? e.message : "Error al importar CSV."); }
    finally { setHolidayActionLoading(false); }
  };

  const selectHolidayFile = (file: File) => {
    setHolidayFileName(file.name);
    void file.text().then(setHolidayCsv);
  };

  const updateTier = <K extends keyof UpsertCommissionPointTierDto>(k: K, v: UpsertCommissionPointTierDto[K]) =>
    setTierForm((p) => ({ ...p, [k]: v }));
  const updateRule = <K extends keyof UpsertLegalDeductionRuleDto>(k: K, v: UpsertLegalDeductionRuleDto[K]) =>
    setRuleForm((p) => ({ ...p, [k]: v }));

  if (loading) return <p className="py-20 text-center text-sm text-muted-foreground">Cargando configuración...</p>;

  return (
    <section className="space-y-6 text-foreground">
      <div>
        <p className="text-sm text-muted-foreground">Remuneraciones</p>
        <h1 className="text-3xl font-bold">Configuración</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Tramos de bono móvil, reglas de descuentos legales y calendario de feriados.
        </p>
      </div>

      <RemunerationsTabs />

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>
      )}

      <PointTiersSection
        tiers={pointTiers}
        editingTierId={editingTierId}
        tierForm={tierForm}
        tierSaving={tierSaving}
        onAdd={addTier}
        onEdit={editTier}
        onChange={updateTier}
        onSave={() => void saveTier()}
        onCancel={() => setEditingTierId(null)}
        onDelete={(tier) => void deleteTier(tier)}
      />

      <LegalDeductionRulesSection
        rules={deductionRules}
        editingRuleId={editingRuleId}
        ruleForm={ruleForm}
        ruleSaving={ruleSaving}
        onAdd={addRule}
        onEdit={editRule}
        onChange={updateRule}
        onSave={() => void saveRule()}
        onCancel={() => setEditingRuleId(null)}
        onDelete={(rule) => void deleteRule(rule)}
      />

      <HolidayCalendarSection
        year={holidayYear}
        month={holidayMonth}
        source={holidaySource}
        fileName={holidayFileName}
        csv={holidayCsv}
        loading={holidayLoading}
        summary={calendarSummary}
        holidays={holidays}
        onYearChange={setHolidayYear}
        onMonthChange={setHolidayMonth}
        onSourceChange={setHolidaySource}
        onFileSelected={selectHolidayFile}
        onLoad={() => void loadHolidays()}
        onImport={() => void importHolidays()}
      />
    </section>
  );
}
