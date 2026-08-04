import { useCallback, useMemo, useState } from "react";
import {
  createMasterTenant,
  listMasterTenants,
  type CreateMasterTenantInput,
  type MasterTenant,
  type MasterTenantCreateResult,
} from "../../services/masterTenants.service";
import { emptyForm } from "../components/helpers";

interface UseMasterTenantListParams {
  selectedTenantId: string | null;
  onSelectTenant: (tenantId: string) => void;
  setError: (message: string | null) => void;
}

/** Listado de tenants + formulario de alta. */
export function useMasterTenantList({ selectedTenantId, onSelectTenant, setError }: UseMasterTenantListParams) {
  const [items, setItems] = useState<MasterTenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState<CreateMasterTenantInput>(emptyForm);
  const [lastCreatedAdmin, setLastCreatedAdmin] = useState<Pick<MasterTenantCreateResult, "adminUsername" | "invitationToken"> | null>(null);

  const totals = useMemo(
    () => ({
      total: items.length,
      active: items.filter((item) => item.status === "active").length,
      suspended: items.filter((item) => item.status === "suspended").length,
      archived: items.filter((item) => item.status === "archived").length,
    }),
    [items],
  );

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const raw = await listMasterTenants();
      const next: MasterTenant[] = Array.isArray(raw)
        ? raw
        : Array.isArray((raw as { data?: MasterTenant[] })?.data)
          ? (raw as { data?: MasterTenant[] }).data!
          : [];
      setItems(next);
      if (!selectedTenantId && next[0]) {
        onSelectTenant(next[0].id);
      }
    } catch (err) {
      setError((err as Error)?.message || "No se pudieron cargar los tenants");
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, onSelectTenant, setError]);

  const updateForm = (field: keyof CreateMasterTenantInput, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setLastCreatedAdmin(null);
    try {
      const created = await createMasterTenant(form);
      setForm(emptyForm);
      if (created.adminUsername && created.invitationToken) {
        setLastCreatedAdmin({
          adminUsername: created.adminUsername,
          invitationToken: created.invitationToken,
        });
      }
      await cargar();
      onSelectTenant(created.id);
    } catch (err) {
      setError((err as Error)?.message || "No se pudo crear el tenant");
    } finally {
      setSubmitting(false);
    }
  };

  return {
    items,
    loading,
    submitting,
    form,
    lastCreatedAdmin,
    totals,
    cargar,
    updateForm,
    handleCreate,
    setLastCreatedAdmin,
  };
}
