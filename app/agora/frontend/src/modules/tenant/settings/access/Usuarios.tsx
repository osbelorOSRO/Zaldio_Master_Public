import { TokenModal } from "@/modules/tenant/settings/access/components/TokenModal";
import { PhoneAccessModal } from "@/modules/tenant/settings/access/components/PhoneAccessModal";
import { UsuariosToolbar } from "@/modules/tenant/settings/access/components/UsuariosToolbar";
import { UsuariosTable } from "@/modules/tenant/settings/access/components/UsuariosTable";
import { useUsuarios } from "@/modules/tenant/settings/access/hooks/useUsuarios";

export default function Usuarios() {
  const {
    usuarios,
    roles,
    editandoId,
    form,
    modal,
    copiado,
    search,
    setSearch,
    phoneAccessModal,
    vis,
    colVisible,
    toggleCol,
    resetCols,
    showPicker,
    setShowPicker,
    pickerRef,
    filteredUsuarios,
    handleEdit,
    handleCancel,
    handleChange,
    handleGuardar,
    handleAgregar,
    accionResetPassword,
    accionReset2FA,
    accionDesbloquear,
    accionRegenerarInvitacion,
    accionCancelarPreregistro,
    copiarToken,
    cerrarTokenModal,
    abrirPhoneAccess,
    cerrarPhoneAccess,
    actualizarPhoneAccess,
    agregarPhoneAccess,
    quitarPhoneAccess,
    guardarPhoneAccess,
  } = useUsuarios();

  return (
    <section className="space-y-6">
      {modal && (
        <TokenModal modal={modal} copiado={copiado} onCopy={copiarToken} onClose={cerrarTokenModal} />
      )}

      {phoneAccessModal && (
        <PhoneAccessModal
          user={phoneAccessModal.user}
          items={phoneAccessModal.items}
          loading={phoneAccessModal.loading}
          saving={phoneAccessModal.saving}
          onClose={cerrarPhoneAccess}
          onUpdateItem={actualizarPhoneAccess}
          onAddItem={agregarPhoneAccess}
          onRemoveItem={quitarPhoneAccess}
          onSave={() => void guardarPhoneAccess()}
        />
      )}

      <UsuariosToolbar
        search={search}
        onSearchChange={setSearch}
        onAgregar={handleAgregar}
        colVisible={colVisible}
        showPicker={showPicker}
        pickerRef={pickerRef}
        onToggleCol={toggleCol}
        onResetCols={resetCols}
        onTogglePicker={() => setShowPicker(!showPicker)}
      />

      <UsuariosTable
        usuarios={filteredUsuarios}
        roles={roles}
        vis={vis}
        editandoId={editandoId}
        form={form}
        onEdit={handleEdit}
        onCancel={handleCancel}
        onChange={handleChange}
        onGuardar={() => void handleGuardar()}
        onResetPassword={accionResetPassword}
        onReset2FA={accionReset2FA}
        onDesbloquear={accionDesbloquear}
        onRegenerarInvitacion={accionRegenerarInvitacion}
        onCancelarPreregistro={accionCancelarPreregistro}
        onAbrirPhoneAccess={(usuario) => void abrirPhoneAccess(usuario)}
      />

      <p className="text-xs text-muted-foreground">Total: {usuarios.length} usuario{usuarios.length !== 1 ? "s" : ""}</p>
    </section>
  );
}
