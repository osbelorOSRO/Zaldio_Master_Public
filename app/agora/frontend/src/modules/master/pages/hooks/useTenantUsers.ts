import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  listTenantUsuarios,
  resetTenantUsuarioPassword,
  resetTenantUsuario2FA,
  desbloquearTenantUsuario,
  regenerarInvitacionTenantUsuario,
  updateTenantUser,
  type MasterUpdateUsuario,
  type TenantUser,
  type TenantUserTokenResult,
} from "../../services/masterTenants.service";

// Campos editables del formulario inline (el rol no se edita desde master).
export type EditForm = {
  nombre: string;
  apellido: string;
  run: string;
  email: string;
  telefono: string;
};

const emptyEditForm = (u: TenantUser): EditForm => ({
  nombre: u.nombre ?? "",
  apellido: u.apellido ?? "",
  run: u.run ?? "",
  email: u.email ?? "",
  telefono: u.telefono ?? "",
});

export const tenantUsersKey = (tenantId: string | undefined) => ["master", "tenant-users", tenantId] as const;

/**
 * Listado de usuarios de un tenant (vista master) + acciones administrativas
 * (reset password/2FA, desbloqueo, regenerar invitación) + edición inline de
 * datos personales.
 */
export function useTenantUsers(tenantId: string | undefined) {
  const [tokenResult, setTokenResult] = useState<TenantUserTokenResult | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const { data: users = [], isLoading: loading, error: loadErrorObj, refetch } = useQuery({
    queryKey: tenantUsersKey(tenantId),
    queryFn: () => listTenantUsuarios(tenantId!),
    enabled: !!tenantId,
  });

  const error = loadErrorObj ? "No se pudo cargar usuarios del tenant. Verificá que el backend del tenant esté activo." : null;

  const load = useCallback(async () => { await refetch(); }, [refetch]);

  const runAction = async (
    key: string,
    fn: () => Promise<TenantUserTokenResult | { message: string }>,
  ) => {
    setActionLoading(key);
    try {
      const result = await fn();
      if ("invitationToken" in result || "resetToken" in result || "bypassToken" in result) {
        setTokenResult(result as TenantUserTokenResult);
      }
      void load();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      alert(msg ?? "Error al ejecutar acción");
    } finally {
      setActionLoading(null);
    }
  };

  const startEdit = (user: TenantUser) => {
    setEditingId(user.id);
    setEditForm(emptyEditForm(user));
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm(null);
  };

  const editField = (field: keyof EditForm, value: string) => {
    setEditForm((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const saveEdit = async (userId: number) => {
    if (!editForm || !tenantId) return;
    const fields: MasterUpdateUsuario = {
      nombre: editForm.nombre.trim(),
      apellido: editForm.apellido.trim(),
      run: editForm.run.trim(),
      email: editForm.email.trim(),
      telefono: editForm.telefono.trim(),
    };
    setSavingEdit(true);
    try {
      await updateTenantUser(tenantId, userId, fields);
      cancelEdit();
      await load();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      alert(msg ?? "Error al actualizar usuario");
    } finally {
      setSavingEdit(false);
    }
  };

  const resetPassword = (userId: number) =>
    tenantId ? runAction(`pw-${userId}`, () => resetTenantUsuarioPassword(tenantId, userId)) : undefined;

  const reset2FA = (userId: number) =>
    tenantId ? runAction(`2fa-${userId}`, () => resetTenantUsuario2FA(tenantId, userId)) : undefined;

  const unblock = (userId: number) =>
    tenantId ? runAction(`unblock-${userId}`, () => desbloquearTenantUsuario(tenantId, userId)) : undefined;

  const regenerateInvitation = (userId: number) =>
    tenantId ? runAction(`inv-${userId}`, () => regenerarInvitacionTenantUsuario(tenantId, userId)) : undefined;

  return {
    users,
    loading,
    error,
    load,
    tokenResult,
    setTokenResult,
    actionLoading,
    editingId,
    editForm,
    savingEdit,
    startEdit,
    cancelEdit,
    editField,
    saveEdit,
    resetPassword,
    reset2FA,
    unblock,
    regenerateInvitation,
  };
}
