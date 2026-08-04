import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getSalesAnalysis, upsertSalesAnalysis } from "@/services/metaInbox.service";
import type { SalesAnalysis, SalesAnalysisUpdate } from "@/types/metaInbox";

const DEFAULT_FORM: SalesAnalysisUpdate = {
  leadType: "DESCONOCIDO",
  ageRange: "NO_DEFINIDO",
  sex: "NO_IDENTIFICADO",
  customerType: "NO_DEFINIDO",
  purchaseIntent: "NO_DEFINIDO",
  result: "EN_PROCESO",
  planContracted: null,
  saleType: null,
  lossReason: null,
  verbalizationTags: [],
  verbalizationText: null,
};

const salesKey = (sessionId: string) => ["metaInbox", "salesAnalysis", sessionId] as const;

type SalesDraft = {
  sessionId: string;
  value: SalesAnalysisUpdate;
};

const mapSalesAnalysisToForm = (data: SalesAnalysis): SalesAnalysisUpdate => ({
  leadType: data.leadType,
  ageRange: data.ageRange,
  sex: data.sex,
  customerType: data.customerType,
  purchaseIntent: data.purchaseIntent,
  result: data.result,
  planContracted: data.planContracted,
  saleType: data.saleType,
  lossReason: data.lossReason,
  verbalizationTags: data.verbalizationTags,
  verbalizationText: data.verbalizationText,
});

export function useSalesAnalysis(sessionId: string | null) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<SalesDraft | null>(null);
  const [savedSessionId, setSavedSessionId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: salesKey(sessionId!),
    queryFn: () => getSalesAnalysis(sessionId!),
    enabled: !!sessionId,
    staleTime: 60_000,
  });

  const baseForm = data ? mapSalesAnalysisToForm(data) : DEFAULT_FORM;
  const form = draft?.sessionId === sessionId ? draft.value : baseForm;
  const saved = savedSessionId === sessionId;

  const { mutateAsync, isPending: saving } = useMutation({
    mutationFn: (payload: SalesAnalysisUpdate) => upsertSalesAnalysis(sessionId!, payload),
    onSuccess: (result: SalesAnalysis) => {
      qc.setQueryData(salesKey(sessionId!), result);
      const currentSessionId = sessionId!;
      setDraft((prev) => (prev?.sessionId === currentSessionId ? null : prev));
      setSavedSessionId(currentSessionId);
      setTimeout(() => {
        setSavedSessionId((prev) => (prev === currentSessionId ? null : prev));
      }, 2500);
    },
  });

  const handleChange = (patch: Partial<SalesAnalysisUpdate>) => {
    if (!sessionId) return;
    setSavedSessionId(null);
    setDraft((prev) => {
      const current = prev?.sessionId === sessionId ? prev.value : form;
      const next = { ...current, ...patch };
      if (next.result !== "GANADO") { next.planContracted = null; next.saleType = null; }
      if (next.result !== "PERDIDO") { next.lossReason = null; }
      return { sessionId, value: next };
    });
  };

  const handleToggleTag = (tag: string) => {
    if (!sessionId) return;
    setSavedSessionId(null);
    setDraft((prev) => {
      const current = prev?.sessionId === sessionId ? prev.value : form;
      const tags = current.verbalizationTags ?? [];
      return {
        sessionId,
        value: {
          ...current,
          verbalizationTags: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag],
        },
      };
    });
  };

  const handleSave = () => {
    if (!sessionId) return;
    return mutateAsync(form);
  };

  return { form, isLoading, saving, saved, handleChange, handleToggleTag, handleSave };
}
