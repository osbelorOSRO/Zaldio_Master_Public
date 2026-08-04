import { ErrorBanner } from "@/components/ErrorBanner";
import { AgendaHeader } from "./components/AgendaHeader";
import { AgendaTabs } from "./components/AgendaTabs";
import { AgendaToolbar } from "./components/AgendaToolbar";
import { ContactsTable } from "./components/ContactsTable";
import { ContactsPagination } from "./components/ContactsPagination";
import { EditContactModal } from "./components/EditContactModal";
import { CreateContactModal } from "./components/CreateContactModal";
import { useContactsList } from "./hooks/useContactsList";
import { useColumnVisibility } from "./hooks/useColumnVisibility";
import { useCreateContactForm } from "./hooks/useCreateContactForm";
import { useEditContactModal } from "./hooks/useEditContactModal";

export default function Agenda() {
  const list = useContactsList();
  const columns = useColumnVisibility();
  const createForm = useCreateContactForm({
    onCreated: list.refreshAndResetToWhatsapp,
    setError: list.setError,
  });
  const editModal = useEditContactModal({ onSaved: list.refresh });

  return (
    <>
      <div className="space-y-6">
        <AgendaHeader
          total={list.total}
          showCreateButton={list.activeTab === "WHATSAPP"}
          onCreateClick={createForm.open}
        />

        <ErrorBanner message={list.error} />

        <AgendaTabs activeTab={list.activeTab} onChange={list.changeTab} />

        <AgendaToolbar
          searchInput={list.searchInput}
          onSearchChange={list.setSearchInput}
          colVisible={columns.colVisible}
          onToggleCol={columns.toggleCol}
          onResetCols={columns.resetCols}
        />

        <div className="rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <ContactsTable
              items={list.items}
              loading={list.loading}
              search={list.search}
              colVisible={columns.colVisible}
              preparingFor={list.preparingFor}
              onOpenInbox={list.handleOpenInbox}
              onEditContact={editModal.open}
            />
          </div>

          {!list.loading && list.items.length > 0 && (
            <ContactsPagination
              page={list.page}
              total={list.total}
              totalPages={list.totalPages}
              hasNext={list.hasNext}
              loading={list.loading}
              onPrev={() => list.setPage((p) => Math.max(1, p - 1))}
              onNext={() => list.setPage((p) => p + 1)}
            />
          )}
        </div>
      </div>

      {editModal.contact && (
        <EditContactModal
          contact={editModal.contact}
          form={editModal.form}
          saving={editModal.saving}
          error={editModal.error}
          blockingWa={editModal.blockingWa}
          blockFeedback={editModal.blockFeedback}
          onClose={editModal.close}
          onFieldChange={editModal.updateField}
          onSubmit={editModal.handleSubmit}
          onBlock={editModal.handleBlock}
        />
      )}

      {createForm.showCreate && (
        <CreateContactModal
          form={createForm.createForm}
          saving={createForm.saving}
          onClose={createForm.close}
          onFieldChange={createForm.updateField}
          onSubmit={createForm.handleSubmit}
        />
      )}
    </>
  );
}
