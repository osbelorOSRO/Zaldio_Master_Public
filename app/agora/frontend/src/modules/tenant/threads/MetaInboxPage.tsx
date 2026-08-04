import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import useEsMovil from "@/hooks/useEsMovil";
import ChatAnimation from "@/components/ChatAnimation";
import { useMetaInbox } from "@/modules/metaInbox/hooks/useMetaInbox";
import { useContactForm } from "@/modules/metaInbox/hooks/useContactForm";
import { useComposer } from "@/modules/metaInbox/hooks/useComposer";
import { usePanelResize } from "@/modules/metaInbox/hooks/usePanelResize";
import { ThreadSidebar } from "@/modules/metaInbox/components/ThreadSidebar";
import { ChatHeader } from "@/modules/metaInbox/components/ChatHeader";
import { MessageBubble } from "@/modules/metaInbox/components/MessageBubble";
import { ComposerView } from "@/modules/metaInbox/components/ComposerView";
import { ContactPanel } from "@/modules/metaInbox/components/ContactPanel";
import { ResizeHandle } from "@/modules/metaInbox/components/ResizeHandle";
import { s } from "@/modules/metaInbox/styles";

const MetaInboxPage: React.FC = () => {
  useNavigate();
  const esMovil = useEsMovil();

  const inbox = useMetaInbox();
  const contactForm = useContactForm(inbox.selectedThread, inbox.mergeThread);
  const composer = useComposer(inbox.selectedSessionId);
  const sidebar = usePanelResize(409, 300, 520);
  const contact = usePanelResize(320, 240, 500);
  const messagesAreaRef = useRef<HTMLDivElement>(null);

  // Al entrar a un chat (o cuando terminan de cargar sus mensajes), saltar
  // directo al último mensaje — el usuario ya eligió ver esa conversación.
  useEffect(() => {
    const el = messagesAreaRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [inbox.selectedSessionId, inbox.loadingMessages]);

  const handleSend = async () => {
    if (inbox.selectedWhatsappBlocked) return;
    if (inbox.selectedThread && composer.pendingMedia) {
      const ok = await inbox.handleSendMedia(composer.pendingMedia, composer.draft);
      if (ok) {
        composer.clearDraft();
        composer.setPendingMedia(null);
      }
      return;
    }
    if (!composer.draft.trim()) return;
    await inbox.handleSend(composer.draft);
    composer.clearDraft();
  };

  return (
    <div className={s.pagina}>
      {inbox.error && <div className={s.errorBanner}>{inbox.error}</div>}

      <main className={`${s.mainBase} ${esMovil ? "" : "flex"}`}>
        {/* Sidebar de hilos */}
        <ThreadSidebar
          filteredThreads={inbox.filteredThreads}
          totalLoaded={inbox.threads.length}
          selectedSessionId={inbox.selectedSessionId}
          loadingThreads={inbox.loadingThreads}
          statusView={inbox.statusView}
          searchQuery={inbox.searchQuery}
          providerFilter={inbox.providerFilter}
          attentionFilter={inbox.attentionFilter}
          assignmentView={inbox.assignmentView}
          mobileHidden={esMovil && inbox.mobileShowChat}
          hasNextPage={inbox.hasNextPage}
          isFetchingNextPage={inbox.isFetchingNextPage}
          nowTick={inbox.nowTick}
          hasControlAgentes={inbox.hasControlAgentes}
          queueAlertSummary={inbox.queueAlertSummary}
          getUnreadCount={inbox.getUnreadCount}
          width={esMovil ? undefined : sidebar.width}
          onStatusChange={inbox.setStatusView}
          onSearchChange={inbox.setSearchQuery}
          onProviderChange={inbox.setProviderFilter}
          onAttentionChange={inbox.setAttentionFilter}
          onAssignmentViewChange={inbox.setAssignmentView}
          onSelectThread={(sessionId) => {
            inbox.selectThread(sessionId);
            if (esMovil) inbox.setMobileShowChat(true);
          }}
          onViewDetail={(sessionId) => inbox.selectThread(sessionId, true)}
          onLoadMore={() => void inbox.fetchNextPage()}
        />

        {/* Divisor redimensionable sidebar ↔ chat */}
        {!esMovil && !inbox.mobileShowChat && (
          <ResizeHandle onMouseDown={sidebar.onMouseDown} onKeyDown={sidebar.onKeyDown} />
        )}

        {/* Panel de chat */}
        <section
          className={
            esMovil
              ? inbox.mobileShowChat && !inbox.showContactPanel
                ? s.chatPanel
                : "hidden"
              : s.chatPanel
          }
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[image:var(--topography-background)] bg-cover bg-center bg-no-repeat"
            style={{ opacity: "var(--topography-opacity)" }}
          />

          <div className="relative z-10 flex h-full min-h-0 flex-1 flex-col">
            {!inbox.selectedThread ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <ChatAnimation />
                <h1 className="mt-8 text-3xl font-bold text-foreground">Agora Web</h1>
                <p className="mt-4 max-w-md text-center text-muted-foreground">
                  Envía y recibe mensajes de tus contactos.
                </p>
              </div>
            ) : (
              <>
                <ChatHeader
                  thread={inbox.selectedThread}
                  nowTick={inbox.nowTick}
                  blocked={inbox.selectedWhatsappBlocked}
                  queueAlertLevel={inbox.selectedThreadQueueAlertLevel}
                  queueWaiting={inbox.selectedThreadIsHumanQueue}
                  canClaim={inbox.canClaimSelectedThread}
                  claiming={inbox.claimingThread}
                  canRelease={inbox.canReleaseSelectedThread}
                  releasing={inbox.releasingThread}
                  onClaim={() =>
                    inbox.selectedSessionId
                      ? void inbox.handleClaimThread(inbox.selectedSessionId)
                      : undefined
                  }
                  onRelease={() =>
                    inbox.selectedSessionId
                      ? void inbox.handleReleaseThread(inbox.selectedSessionId)
                      : undefined
                  }
                  onClose={() => {
                    if (esMovil) inbox.setMobileShowChat(false);
                    inbox.closeChat();
                  }}
                />

                <div className={s.messagesArea} ref={messagesAreaRef}>
                  {inbox.selectedWhatsappBlocked && (
                    <div className="mb-3 rounded-lg border border-border bg-muted px-4 py-3 text-sm font-bold text-foreground">
                      Bloqueaste a este contacto. Desbloquéalo para volver a chatear.
                    </div>
                  )}
                  {inbox.loadingMessages && (
                    <div className={s.loadingText}>Cargando mensajes...</div>
                  )}
                  {!inbox.loadingMessages &&
                    inbox.messages.map((msg) => (
                      <MessageBubble key={msg.externalEventId} msg={msg} />
                    ))}
                </div>

                <ComposerView
                  draft={composer.draft}
                  pendingMedia={composer.pendingMedia}
                  blocked={inbox.selectedWhatsappBlocked}
                  sending={inbox.sending}
                  showRecorder={composer.showRecorder}
                  showRespuestasPanel={composer.showRespuestasPanel}
                  slashSuggestions={composer.slashSuggestions}
                  textareaRef={composer.textareaRef}
                  onDraftChange={composer.handleDraftChange}
                  onSend={handleSend}
                  onSendMedia={(file) => void inbox.handleSendMedia(file)}
                  onSetPendingMedia={composer.setPendingMedia}
                  onApplyRespuesta={composer.applyRespuesta}
                  onToggleRecorder={() => composer.setShowRecorder((p) => !p)}
                  onToggleRespuestas={() => composer.setShowRespuestasPanel((p) => !p)}
                  showStickerPanel={composer.showStickerPanel}
                  onToggleStickers={() => composer.setShowStickerPanel((p) => !p)}
                  onSendSticker={(url) => { void inbox.handleSendSticker(url); composer.setShowStickerPanel(false); }}
                />
              </>
            )}
          </div>
        </section>

        {/* Divisor redimensionable chat ↔ contacto */}
        {!esMovil && inbox.showContactPanel && (
          <ResizeHandle onMouseDown={contact.onMouseDown} onKeyDown={contact.onKeyDown} />
        )}

        {/* Panel de contacto */}
        {inbox.showContactPanel && inbox.selectedThread && (
          <ContactPanel
            thread={inbox.selectedThread}
            contactForm={contactForm.contactForm}
            savingContact={contactForm.savingContact}
            savingThreadControl={inbox.savingThreadControl}
            assigningThread={inbox.assigningThread}
            releasingThread={inbox.releasingThread}
            canManualAssign={inbox.canManualAssignSelectedThread}
            canRelease={inbox.canReleaseSelectedThread}
            canArchiveThread={inbox.hasControlAgentes}
            assignmentUsers={inbox.assignmentUsers}
            width={esMovil ? undefined : contact.width}
            className={esMovil ? "flex-1 min-w-0" : undefined}
            onClose={() => inbox.setDetailSessionId(null)}
            onContactFormChange={(patch) =>
              contactForm.setContactForm((prev) => ({ ...prev, ...patch }))
            }
            onSaveContact={contactForm.handleSaveContact}
            onThreadControlChange={(patch) => void inbox.handleThreadControlChange(patch)}
            onReopen={() => inbox.selectedSessionId ? void inbox.handleReopenThread(inbox.selectedSessionId) : undefined}
            onCreateNewAttention={() => void inbox.handleCreateNewAttention()}
            onAssign={(userId) =>
              inbox.selectedSessionId ? void inbox.handleAssignThread(inbox.selectedSessionId, userId) : undefined
            }
            onRelease={() =>
              inbox.selectedSessionId ? void inbox.handleReleaseThread(inbox.selectedSessionId) : undefined
            }
          />
        )}
      </main>
    </div>
  );
};

export default MetaInboxPage;
