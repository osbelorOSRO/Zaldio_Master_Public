import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getLeads, type LeadsFilter } from "@/services/leads.service";
import {
  connectSocket,
  offMetaInboxThreadUpsert,
  onMetaInboxThreadUpsert,
} from "@/services/socket";
import { routeTo } from "@/routing";
import { ErrorBanner } from "@/components/ErrorBanner";
import { LeadsFilterPanel } from "./components/LeadsFilterPanel";
import { LeadsColumnPicker } from "./components/LeadsColumnPicker";
import { LeadsTable } from "./components/LeadsTable";
import { LeadsPagination } from "./components/LeadsPagination";
import { COL_VIS_STORE, DEFAULT_VISIBLE, PAGE_SIZE, type ColKey } from "./constants";
import { loadColVisibility, monthRange } from "./utils";

// ── Component ─────────────────────────────────────────────────────────────────

const leadsKey = (filters: LeadsFilter, page: number) => ["leads", filters, page] as const;

export default function LeadsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const defaults = monthRange();

  const [filters, setFilters] = useState<LeadsFilter>({
    dateFrom: defaults.dateFrom,
    dateTo:   defaults.dateTo,
  });
  const [draftFilters, setDraftFilters] = useState<LeadsFilter>(filters);
  const [filtersOpen, setFiltersOpen]   = useState(false);
  const [page, setPage]       = useState(1);

  const [colVisible, setColVisible] = useState<Record<ColKey, boolean>>(loadColVisibility);
  const [showColPicker, setShowColPicker] = useState(false);
  const colPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem(COL_VIS_STORE, JSON.stringify(colVisible));
  }, [colVisible]);

  useEffect(() => {
    if (!showColPicker) return;
    const handler = (e: MouseEvent) => {
      if (colPickerRef.current && !colPickerRef.current.contains(e.target as Node))
        setShowColPicker(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showColPicker]);

  useEffect(() => {
    connectSocket();
    onMetaInboxThreadUpsert(() => {
      void qc.invalidateQueries({ queryKey: ["leads"] });
    });
    return () => {
      offMetaInboxThreadUpsert();
    };
  }, [qc]);

  const { data, isLoading: loading, error: loadError } = useQuery({
    queryKey: leadsKey(filters, page),
    queryFn: () => getLeads({
      ...filters,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const error = loadError ? (loadError instanceof Error ? loadError.message : "Error al cargar leads") : null;

  const applyFilters = () => { setFilters(draftFilters); setPage(1); };
  const resetFilters = () => {
    const d = { dateFrom: defaults.dateFrom, dateTo: defaults.dateTo };
    setDraftFilters(d); setFilters(d); setPage(1);
  };
  const vis = (k: ColKey) => colVisible[k];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Leads</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Seguimiento de leads — {total} en vista actual.
        </p>
      </div>

      <ErrorBanner message={error} />

      <LeadsFilterPanel
        filtersOpen={filtersOpen}
        onToggleOpen={() => setFiltersOpen((v) => !v)}
        draftFilters={draftFilters}
        onDraftChange={(patch) => setDraftFilters((f) => ({ ...f, ...patch }))}
        onApply={applyFilters}
        onReset={resetFilters}
      />

      <LeadsColumnPicker
        colVisible={colVisible}
        showColPicker={showColPicker}
        onToggleShow={() => setShowColPicker((v) => !v)}
        onToggleCol={(key) => setColVisible((p) => ({ ...p, [key]: !p[key] }))}
        onResetCols={() => setColVisible(DEFAULT_VISIBLE)}
        colPickerRef={colPickerRef}
      />

      {/* Table */}
      <div className="rounded-xl border border-border bg-card">
        <LeadsTable
          items={items}
          loading={loading}
          vis={vis}
          onViewThread={(sessionId) => navigate(routeTo.metaInboxBySession(sessionId))}
        />

        {!loading && items.length > 0 && (
          <LeadsPagination
            page={page}
            totalPages={totalPages}
            total={total}
            pageSize={PAGE_SIZE}
            loading={loading}
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => p + 1)}
          />
        )}
      </div>
    </div>
  );
}
