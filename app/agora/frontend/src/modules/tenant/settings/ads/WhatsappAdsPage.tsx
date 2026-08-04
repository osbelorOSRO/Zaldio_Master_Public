import { AdsHeader } from "@/modules/tenant/settings/ads/components/AdsHeader";
import { AdsTabs } from "@/modules/tenant/settings/ads/components/AdsTabs";
import { StatsSummaryBar } from "@/modules/tenant/settings/ads/components/StatsSummaryBar";
import { WhatsappAdPreviewCard } from "@/modules/tenant/settings/ads/components/WhatsappAdPreviewCard";
import { WhatsappAdDetailPanel } from "@/modules/tenant/settings/ads/components/WhatsappAdDetailPanel";
import { MarketplaceAdPreviewCard } from "@/modules/tenant/settings/ads/components/MarketplaceAdPreviewCard";
import { MarketplaceAdDetailPanel } from "@/modules/tenant/settings/ads/components/MarketplaceAdDetailPanel";
import { useWhatsappAdsPage } from "@/modules/tenant/settings/ads/hooks/useWhatsappAdsPage";
import { ErrorBanner } from "@/components/ErrorBanner";

export default function WhatsappAdsPage() {
  const {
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
  } = useWhatsappAdsPage();

  return (
    <section className="space-y-6">

      {/* Encabezado */}
      <AdsHeader
        showDownload={tab === "whatsapp"}
        downloadDisabled={leads.length === 0}
        onDownload={handleDownloadCsv}
      />

      {/* Nav tabs */}
      <AdsTabs activeTab={tab} onChange={setTab} />

      <ErrorBanner message={error} className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive" />
      {loading && <p className="text-sm text-muted-foreground">Cargando anuncios...</p>}

      {/* Tab WhatsApp Ads */}
      {!loading && tab === "whatsapp" && (
        <div className="space-y-6">

          {/* Stats globales — inline */}
          <StatsSummaryBar
            items={[
              { label: "Anuncios", value: ads.length },
              { label: "Únicos", value: totalUnique },
              { label: "Eventos", value: totalSeen },
            ]}
          />

          {!current && (
            <p className="text-sm text-muted-foreground">Aún no hay leads con externalAdReply registrado.</p>
          )}

          {current && (
            <main className="grid flex-1 gap-6 lg:grid-cols-[minmax(300px,400px)_1fr]">
              <WhatsappAdPreviewCard ad={current} />
              <WhatsappAdDetailPanel
                current={current}
                currentLeads={currentLeads}
                page={page}
                total={ads.length}
                onPrev={goToPrevPage}
                onNext={goToNextPage}
              />
            </main>
          )}
        </div>
      )}

      {/* Tab Marketplace */}
      {!loading && tab === "marketplace" && (
        <div className="space-y-6">
          {fcaAds.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sin artículos detectados aún. Aparecen cuando un comprador inicia conversación desde un listing de Marketplace.
            </p>
          ) : (
            <>
              {/* Stats globales — inline */}
              <StatsSummaryBar
                items={[
                  { label: "Artículos", value: fcaAds.length },
                  { label: "Únicos", value: fcaAds.reduce((acc, a) => acc + Number(a.uniqueSessions || 0), 0) },
                  { label: "Mensajes", value: fcaAds.reduce((acc, a) => acc + Number(a.seenCount || 0), 0) },
                ]}
              />

              {fcaCurrent && (
                <main className="grid flex-1 gap-6 lg:grid-cols-[minmax(300px,400px)_1fr]">
                  <MarketplaceAdPreviewCard ad={fcaCurrent} />
                  <MarketplaceAdDetailPanel
                    current={fcaCurrent}
                    currentLeads={fcaCurrentLeads}
                    page={fcaPage}
                    total={fcaAds.length}
                    onPrev={goToPrevFcaPage}
                    onNext={goToNextFcaPage}
                  />
                </main>
              )}
            </>
          )}
        </div>
      )}

    </section>
  );
}
