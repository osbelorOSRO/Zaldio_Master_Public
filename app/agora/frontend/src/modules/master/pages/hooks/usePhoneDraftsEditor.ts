import { useState } from "react";
import { replaceMasterTenantPhones, type ReplaceMasterTenantPhonesInput } from "../../services/masterTenants.service";
import type { PhoneDraft } from "../components/TenantPhonesPanel";

interface UsePhoneDraftsEditorParams {
  phoneDrafts: PhoneDraft[];
  setPhoneDrafts: React.Dispatch<React.SetStateAction<PhoneDraft[]>>;
  selectedTenantId: string | null;
  setError: (message: string | null) => void;
  refreshDetail: (tenantId: string) => Promise<void>;
}

/** Edicion local de los borradores de telefonos del tenant seleccionado + guardado. */
export function usePhoneDraftsEditor({
  phoneDrafts,
  setPhoneDrafts,
  selectedTenantId,
  setError,
  refreshDetail,
}: UsePhoneDraftsEditorParams) {
  const [savingPhones, setSavingPhones] = useState(false);

  const addPhoneDraft = () => {
    setPhoneDrafts((prev) => [
      ...prev,
      { id: `phone-${Date.now()}-${Math.random().toString(16).slice(2)}`, phone: "", label: "", sessionId: "" },
    ]);
  };

  const updatePhoneDraft = (
    index: number,
    patch: Partial<{ phone: string; label: string; sessionId: string }>,
  ) => {
    setPhoneDrafts((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const removePhoneDraft = (index: number) => {
    setPhoneDrafts((prev) => prev.filter((_, i) => i !== index));
  };

  const savePhones = async () => {
    if (!selectedTenantId) return;
    setSavingPhones(true);
    setError(null);
    try {
      await replaceMasterTenantPhones(
        selectedTenantId,
        phoneDrafts.reduce<ReplaceMasterTenantPhonesInput>((acc, item) => {
          if (item.phone.trim()) {
            acc.push({
              phone: item.phone,
              label: item.label || undefined,
              sessionId: item.sessionId || undefined,
            });
          }
          return acc;
        }, []),
      );
      await refreshDetail(selectedTenantId);
    } catch (err) {
      setError((err as Error)?.message || "No se pudieron guardar los teléfonos");
    } finally {
      setSavingPhones(false);
    }
  };

  return {
    savingPhones,
    addPhoneDraft,
    updatePhoneDraft,
    removePhoneDraft,
    savePhones,
  };
}
