import { useEffect, useMemo, useReducer, useState } from "react";
import { listWhatsappAdLeadStats, listFcaMarketplaceLeadStats } from "@/services/metaInbox.service";
import type {
  WhatsappAdLeadRow,
  WhatsappAdLeadStatsItem,
  FcaMarketplaceLeadStatsItem,
  FcaMarketplaceLeadRow,
} from "@/types/metaInbox";
import { downloadCsv } from "../utils";
import type { Tab } from "../constants";

type AdsState = {
  ads: WhatsappAdLeadStatsItem[];
  leads: WhatsappAdLeadRow[];
  page: number;
  loading: boolean;
  error: string;
  fcaAds: FcaMarketplaceLeadStatsItem[];
  fcaLeads: FcaMarketplaceLeadRow[];
  fcaPage: number;
};

type AdsAction =
  | { type: "loading" }
  | {
      type: "success";
      ads: WhatsappAdLeadStatsItem[];
      leads: WhatsappAdLeadRow[];
      fcaAds: FcaMarketplaceLeadStatsItem[];
      fcaLeads: FcaMarketplaceLeadRow[];
    }
  | { type: "error"; message: string }
  | { type: "page"; page: number }
  | { type: "fcaPage"; page: number };

const INITIAL_ADS_STATE: AdsState = {
  ads: [],
  leads: [],
  page: 0,
  loading: true,
  error: "",
  fcaAds: [],
  fcaLeads: [],
  fcaPage: 0,
};

const adsReducer = (state: AdsState, action: AdsAction): AdsState => {
  switch (action.type) {
    case "loading":
      return { ...state, loading: true, error: "" };
    case "success":
      return {
        ...state,
        ads: action.ads,
        leads: action.leads,
        page: 0,
        loading: false,
        error: "",
        fcaAds: action.fcaAds,
        fcaLeads: action.fcaLeads,
        fcaPage: 0,
      };
    case "error":
      return { ...state, loading: false, error: action.message };
    case "page":
      return { ...state, page: action.page };
    case "fcaPage":
      return { ...state, fcaPage: action.page };
  }
};

export function useWhatsappAdsPage() {
  const [tab, setTab] = useState<Tab>("whatsapp");
  const [{ ads, leads, page, loading, error, fcaAds, fcaLeads, fcaPage }, dispatchAds] =
    useReducer(adsReducer, INITIAL_ADS_STATE);

  useEffect(() => {
    const load = async () => {
      dispatchAds({ type: "loading" });
      try {
        const [waData, fcaData] = await Promise.all([
          listWhatsappAdLeadStats(),
          listFcaMarketplaceLeadStats(),
        ]);
        dispatchAds({
          type: "success",
          ads: waData.items || [],
          leads: waData.leads || [],
          fcaAds: fcaData.items || [],
          fcaLeads: fcaData.leads || [],
        });
      } catch (err) {
        console.error("Error cargando ads:", err);
        dispatchAds({ type: "error", message: "No se pudo cargar la estadística de anuncios." });
      }
    };
    void load();
  }, []);

  const current = ads[page] || null;
  const currentLeads = useMemo(
    () => leads.filter((lead) => lead.sourceId === current?.sourceId),
    [current?.sourceId, leads],
  );
  const totalUnique = ads.reduce((acc, item) => acc + Number(item.uniqueSessions || 0), 0);
  const totalSeen = ads.reduce((acc, item) => acc + Number(item.seenCount || 0), 0);

  const fcaCurrent = fcaAds[fcaPage] || null;
  const fcaCurrentLeads = useMemo(
    () => fcaLeads.filter((lead) => lead.sourceId === fcaCurrent?.sourceId),
    [fcaCurrent?.sourceId, fcaLeads],
  );

  const goToPrevPage = () => dispatchAds({ type: "page", page: Math.max(0, page - 1) });
  const goToNextPage = () => dispatchAds({ type: "page", page: Math.min(ads.length - 1, page + 1) });
  const goToPrevFcaPage = () => dispatchAds({ type: "fcaPage", page: Math.max(0, fcaPage - 1) });
  const goToNextFcaPage = () => dispatchAds({ type: "fcaPage", page: Math.min(fcaAds.length - 1, fcaPage + 1) });

  const handleDownloadCsv = () => downloadCsv(leads, ads);

  return {
    tab,
    setTab,
    ads,
    leads,
    loading,
    error,
    current,
    currentLeads,
    page,
    totalUnique,
    totalSeen,
    fcaAds,
    fcaCurrent,
    fcaCurrentLeads,
    fcaPage,
    goToPrevPage,
    goToNextPage,
    goToPrevFcaPage,
    goToNextFcaPage,
    handleDownloadCsv,
  };
}
