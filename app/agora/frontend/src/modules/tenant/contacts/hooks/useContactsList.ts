import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ensureWhatsappThread,
  listMetaInboxContacts,
} from "@/services/metaInbox.service";
import type {
  MetaInboxDirectoryContact,
} from "@/types/metaInbox";
import { routeTo } from "@/routing";
import { PAGE_SIZE, type TabKey } from "../constants";

const contactsListKeys = {
  all: () => ["contacts", "list"] as const,
  page: (search: string, tab: TabKey, page: number) => ["contacts", "list", search, tab, page] as const,
};

/**
 * Listado paginado/filtrado de contactos por canal, más la acción de abrir
 * (o preparar) el inbox de un contacto.
 */
export function useContactsList() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [activeTab, setActiveTab]     = useState<TabKey>("WHATSAPP");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch]           = useState("");
  const [page, setPage]               = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [preparingFor, setPreparingFor] = useState<string | null>(null);

  // ── Search debounce ──────────────────────────────────────────────────────
  useEffect(() => {
    const t = window.setTimeout(() => { setPage(1); setSearch(searchInput.trim()); }, 280);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // ── Fetch ────────────────────────────────────────────────────────────────
  const { data, isLoading: loading, error: loadError } = useQuery({
    queryKey: contactsListKeys.page(search, activeTab, page),
    queryFn: () => listMetaInboxContacts({
      search,
      objectType: activeTab,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
  });

  const error = actionError ?? (loadError ? (loadError instanceof Error ? loadError.message : "No se pudo cargar la agenda.") : null);

  const items      = data?.items ?? [];
  const total      = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const changeTab = (tab: TabKey) => { setActiveTab(tab); setPage(1); };

  const handleOpenInbox = async (contact: MetaInboxDirectoryContact) => {
    if (contact.lastThreadSessionId) {
      navigate(routeTo.metaInboxBySession(contact.lastThreadSessionId));
      return;
    }
    if (contact.objectType !== "WHATSAPP") return;
    setPreparingFor(contact.actorExternalId);
    setActionError(null);
    try {
      const thread = await ensureWhatsappThread(contact.actorExternalId);
      navigate(routeTo.metaInboxBySession(thread.sessionId));
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "No se pudo preparar la conversación.");
    } finally {
      setPreparingFor(null);
    }
  };

  const refresh = () => { void qc.invalidateQueries({ queryKey: contactsListKeys.all() }); };

  /** Vuelve a la pestaña WhatsApp, página 1, y fuerza un refetch. */
  const refreshAndResetToWhatsapp = () => {
    setActiveTab("WHATSAPP");
    setPage(1);
    refresh();
  };

  return {
    activeTab,
    changeTab,
    searchInput,
    setSearchInput,
    search,
    page,
    setPage,
    items,
    total,
    totalPages,
    hasNext: !!data?.hasNext,
    loading,
    error,
    setError: setActionError,
    preparingFor,
    handleOpenInbox,
    refresh,
    refreshAndResetToWhatsapp,
  };
}
