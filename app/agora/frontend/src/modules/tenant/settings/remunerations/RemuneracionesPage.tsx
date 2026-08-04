import { RemunerationsTabs } from "./ConfiguracionRemuneracionesPage/RemunerationsTabs";
import { useRemuneracionesPage } from "./hooks/useRemuneracionesPage";
import { CommissionPackagesSection } from "./RemuneracionesPage/CommissionPackagesSection";
import { PayrollHistorySection } from "./RemuneracionesPage/PayrollHistorySection";
import { PayrollRunSection } from "./RemuneracionesPage/PayrollRunSection";
import { INPUT_CLS, formatPeriod } from "./RemuneracionesPage/shared";
import { VacationsSection } from "./RemuneracionesPage/VacationsSection";

export default function RemuneracionesPage() {
  const {
    profiles,
    commissionPackages,
    payrollRuns,
    vacations,
    weeklyRestPreview,
    loading,
    year,
    setYear,
    month,
    setMonth,
    packageLoading,
    weeklyRestLoadingId,
    qualityBonusSavingKey,
    qualityBonusDrafts,
    setQualityBonusDrafts,
    payrollRunLoading,
    componentSavingId,
    vacationSaving,
    selectedPayrollRunId,
    setSelectedPayrollRunId,
    selectedPayrollRun,
    vacationForm,
    setVacationForm,
    generatePackage,
    approvePackage,
    annulPackage,
    loadWeeklyRest,
    updatePackageQualityBonus,
    generatePayroll,
    applyVacationBonus,
    applyLegalDeductions,
    updateComponent,
    approveRun,
    annulRun,
    createVacation,
    annulVacation,
  } = useRemuneracionesPage();

  return (
    <section className="space-y-6 text-foreground">
      <div>
        <p className="text-sm text-muted-foreground">Remuneraciones</p>
        <h1 className="text-3xl font-bold">Liquidaciones</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Comisiones, semana corrida, bono vacaciones y liquidaciones mensuales de los colaboradores.
        </p>
      </div>

      <RemunerationsTabs />

      {loading ? (
        <p className="py-20 text-center text-sm text-muted-foreground">Cargando...</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card px-5 py-4">
            <p className="text-sm font-semibold text-muted-foreground mr-2">Período de trabajo:</p>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Año</span>
              <input className={`${INPUT_CLS} w-28`} type="number" min={2020} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value))} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Mes</span>
              <input className={`${INPUT_CLS} w-20`} type="number" min={1} max={12} value={month} onChange={(e) => setMonth(Number(e.target.value))} />
            </label>
            <p className="text-sm text-muted-foreground">
              Período seleccionado: <strong className="text-foreground">{formatPeriod(year, month)}</strong>
            </p>
          </div>

          <VacationsSection
            year={year}
            month={month}
            profiles={profiles}
            vacations={vacations}
            vacationForm={vacationForm}
            onVacationFormChange={setVacationForm}
            vacationSaving={vacationSaving}
            onCreate={() => void createVacation()}
            onAnnul={(id) => void annulVacation(id)}
          />

          <CommissionPackagesSection
            year={year}
            month={month}
            commissionPackages={commissionPackages}
            packageLoading={packageLoading}
            weeklyRestLoadingId={weeklyRestLoadingId}
            weeklyRestPreview={weeklyRestPreview}
            qualityBonusSavingKey={qualityBonusSavingKey}
            qualityBonusDrafts={qualityBonusDrafts}
            onQualityBonusDraftChange={(savingKey, amount) =>
              setQualityBonusDrafts((current) => ({ ...current, [savingKey]: amount }))
            }
            onGeneratePackage={(originYear, originMonth, slot) => void generatePackage(originYear, originMonth, slot)}
            onApprovePackage={(pkg) => void approvePackage(pkg)}
            onAnnulPackage={(pkg) => void annulPackage(pkg)}
            onLoadWeeklyRest={(pkg) => void loadWeeklyRest(pkg)}
            onApplyQualityBonus={(packageId, employeeProfileId, amount) => void updatePackageQualityBonus(packageId, employeeProfileId, amount)}
          />

          <PayrollRunSection
            year={year}
            month={month}
            payrollRuns={payrollRuns}
            selectedPayrollRunId={selectedPayrollRunId}
            selectedPayrollRun={selectedPayrollRun}
            payrollRunLoading={payrollRunLoading}
            componentSavingId={componentSavingId}
            onSelectRun={setSelectedPayrollRunId}
            onGeneratePayroll={() => void generatePayroll()}
            onApproveRun={(run) => void approveRun(run)}
            onAnnulRun={(run) => void annulRun(run)}
            onApplyVacationBonus={(run, employeeResultId) => void applyVacationBonus(run, employeeResultId)}
            onApplyLegalDeductions={(run, employeeResultId) => void applyLegalDeductions(run, employeeResultId)}
            onUpdateComponent={(componentId, amount) => void updateComponent(componentId, amount)}
          />

          <PayrollHistorySection payrollRuns={payrollRuns} onSelectRun={setSelectedPayrollRunId} />
        </>
      )}
    </section>
  );
}
