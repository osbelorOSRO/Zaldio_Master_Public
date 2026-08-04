import { useEmpleadosPage } from "./hooks/useEmpleadosPage";
import { RemunerationsTabs } from "./ConfiguracionRemuneracionesPage/RemunerationsTabs";
import { AddEmployeeCard } from "./EmpleadosPage/AddEmployeeCard";
import { EmployeeTable } from "./EmpleadosPage/EmployeeTable";
import { ContractSection } from "./EmpleadosPage/ContractSection";
import { SalaryHistorySection } from "./EmpleadosPage/SalaryHistorySection";
import { PrevisionesSection } from "./EmpleadosPage/PrevisionesSection";
import { VacationSection } from "./EmpleadosPage/VacationSection";
import { ErrorBanner } from "./EmpleadosPage/ErrorBanner";

export default function EmpleadosPage() {
  const page = useEmpleadosPage();

  return (
    <section className="space-y-6 text-foreground">
      <div>
        <p className="text-sm text-muted-foreground">Remuneraciones</p>
        <h1 className="text-3xl font-bold">Colaboradores</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Perfiles laborales que pueden ser incluidos en liquidaciones mensuales.
        </p>
      </div>

      <RemunerationsTabs />

      {page.error && <ErrorBanner message={page.error} />}

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <AddEmployeeCard
          availableUsers={page.availableUsers}
          selectedUserId={page.selectedUserId}
          onSelectedUserIdChange={page.setSelectedUserId}
          onCreate={page.startCreate}
        />
        <EmployeeTable
          totalProfiles={page.profiles.length}
          filteredProfiles={page.filteredProfiles}
          loading={page.loading}
          search={page.search}
          onSearchChange={page.setSearch}
          onEdit={page.startEdit}
          onDelete={(profile) => void page.deleteProfile(profile)}
        />
      </div>

      {page.editingProfile && (
        <>
          <ContractSection
            editingProfile={page.editingProfile}
            contractForm={page.contractForm}
            contractSaving={page.contractSaving}
            isNewProfile={page.isNewProfile}
            supervisors={page.supervisors}
            onChange={page.updateContractForm}
            onCancel={page.cancelEdit}
            onSave={() => void page.saveContract()}
          />

          {!page.isNewProfile && (
            <>
              <SalaryHistorySection
                salaryHistory={page.salaryHistory}
                salaryLoading={page.salaryLoading}
                salaryError={page.salaryError}
                formState={page.salaryFormState}
                onToggleForm={page.toggleSalaryForm}
                onCloseForm={page.closeSalaryForm}
                onFormChange={page.updateSalaryForm}
                onAdd={() => void page.addSalaryEntry()}
                onDelete={(id) => void page.deleteSalaryEntry(id)}
              />

              <PrevisionesSection
                previsionesHistory={page.previsionesHistory}
                previsionesLoading={page.previsionesLoading}
                previsionesError={page.previsionesError}
                formState={page.previsionesFormState}
                onToggleForm={page.togglePrevisionesForm}
                onCloseForm={page.closePrevisionesForm}
                onFormChange={page.updatePrevisionesForm}
                onAdd={() => void page.addPrevisionesEntry()}
                onDelete={(id) => void page.deletePrevisionesEntry(id)}
              />

              <VacationSection
                vacationPeriods={page.vacationPeriods}
                vacationLoading={page.vacationLoading}
                vacationError={page.vacationError}
                periodFormState={page.periodFormState}
                onTogglePeriodForm={page.togglePeriodForm}
                onClosePeriodForm={page.closePeriodForm}
                onPeriodFormChange={page.updatePeriodForm}
                onAddPeriod={() => void page.addVacationPeriod()}
                onDeletePeriod={(id) => void page.deleteVacationPeriod(id)}
                requestFormState={page.requestFormState}
                onToggleRequestForm={page.toggleRequestForm}
                onCloseRequestForm={page.closeRequestForm}
                onRequestFormChange={page.updateRequestForm}
                onAddRequest={() => void page.addVacationRequest()}
                onAnnulRequest={(id) => void page.annulVacationRequest(id)}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
