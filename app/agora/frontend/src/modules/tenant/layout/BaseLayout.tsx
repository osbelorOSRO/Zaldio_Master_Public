import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import SidebarCompacto from "./components/SidebarCompacto";
import BottomNav from "./components/BottomNav";
import { ChevronLeft } from "lucide-react";
import { useSession } from "@/context/SessionContext";
import { ProfilePhotoProvider, useProfilePhoto } from "@/context/ProfilePhotoContext";
import { SidebarProvider, useSidebar } from "@/context/SidebarContext";
import { isImmersivePath, paths } from "@/routing";

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const handler = () => setIsMobile(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return isMobile;
}

export default function BaseLayout() {
  return (
    <SidebarProvider>
      <ProfilePhotoProvider>
        <BaseLayoutInner />
      </ProfilePhotoProvider>
    </SidebarProvider>
  );
}

function BaseLayoutInner() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useSession();
  const isMobile = useIsMobile();
  const { photoUrl } = useProfilePhoto();
  const { expanded, toggle } = useSidebar();
  const isImmersiveSection = isImmersivePath(location.pathname);

  // ── Layout móvil — cero position:fixed, máximo 1 capa compositor GPU ──
  if (isMobile) {
    return (
      <div className="flex flex-col h-[100svh] overflow-hidden bg-transparent">
        {isImmersiveSection && (
          <div className="shrink-0 flex items-center h-12 px-4 border-b border-border bg-background">
            <button
              type="button"
              onClick={() => navigate(paths.home)}
              className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronLeft size={18} />
              Volver
            </button>
          </div>
        )}
        <main
          className={`flex-1 min-h-0 bg-transparent ${
            isImmersiveSection
              ? "overflow-hidden flex flex-col"
              : "overflow-y-auto overscroll-y-contain px-4 pt-4 pb-4"
          }`}
        >
          <Outlet />
        </main>
        {!isImmersiveSection && <BottomNav />}
      </div>
    );
  }

  // ── Layout desktop ──
  return (
    <div className="bg-transparent flex min-h-[100svh] w-full max-w-full">
      <SidebarCompacto />
      <header className="fixed left-0 right-0 top-0 z-40 flex h-16 items-center border-b border-border bg-background transition-all duration-200">
        {/* Logo — mismo ancho que el sidebar, click expande/colapsa */}
        <button
          type="button"
          aria-label={expanded ? "Colapsar menú" : "Expandir menú"}
          className={`flex h-full shrink-0 cursor-pointer items-center border-r border-border transition-[width] duration-200 ${expanded ? "w-64 px-5" : "w-16 justify-center"}`}
          onClick={toggle}
        >
          <img src="/logo.svg" alt="Agora" width={36} height={36} className="shrink-0" />
        </button>
        {/* Zona derecha — usuario */}
        <div className="flex flex-1 items-center justify-end px-4 md:px-8">
          <div className="flex items-center gap-2 md:gap-3">
            <div className="hidden md:block text-right">
              <p className="text-sm font-medium text-foreground">
                {user?.nombre || user?.username || "Usuario"}
              </p>
              <p className="text-xs text-muted-foreground">
                {user?.rol ?? "sin rol"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(paths.profile)}
              title="Ver perfil"
              className="flex h-8 w-8 md:h-10 md:w-10 items-center justify-center rounded-full border border-border bg-secondary text-xs font-medium text-foreground hover:bg-card transition-colors overflow-hidden"
            >
              {photoUrl ? (
                <img src={photoUrl} alt="perfil" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                (user?.nombre?.[0] ?? user?.username?.[0] ?? "U").toUpperCase()
              )}
            </button>
          </div>
        </div>
      </header>
      <main
        className={`flex-none min-w-0 ${expanded ? "ml-64 w-[calc(100%-16rem)]" : "ml-16 w-[calc(100%-4rem)]"} bg-transparent transition-[margin-left,width] duration-200 ${
          isImmersiveSection
            ? "pt-16 h-[100svh] flex flex-col overflow-hidden px-2 pb-2"
            : "pt-[88px] px-4 pb-4 md:px-6 md:pb-6 overflow-x-hidden"
        }`}
      >
        <Outlet />
      </main>
    </div>
  );
}
