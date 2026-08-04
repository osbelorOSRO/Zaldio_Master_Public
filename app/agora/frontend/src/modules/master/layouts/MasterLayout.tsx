import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { useSession } from "@/context/SessionContext";
import { ProfilePhotoProvider, useProfilePhoto } from "@/context/ProfilePhotoContext";
import { SidebarProvider, useSidebar } from "@/context/SidebarContext";
import MasterSidebar from "../components/MasterSidebar";
import MasterBottomNav from "../components/MasterBottomNav";
import { isImmersivePath, paths } from "@/routing";

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768,
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const handler = () => setIsMobile(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return isMobile;
}

export default function MasterLayout() {
  return (
    <SidebarProvider>
      <ProfilePhotoProvider>
        <MasterLayoutInner />
      </ProfilePhotoProvider>
    </SidebarProvider>
  );
}

function MasterLayoutInner() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useSession();
  const isMobile = useIsMobile();
  const { expanded } = useSidebar();
  const { photoUrl } = useProfilePhoto();
  const isImmersiveSection = isImmersivePath(location.pathname);

  if (isMobile) {
    return (
      <div className="flex h-[100svh] flex-col overflow-hidden bg-transparent">
        {isImmersiveSection && (
          <div className="shrink-0 flex h-12 items-center border-b border-border bg-background px-4">
            <button
              type="button"
              onClick={() => navigate(paths.masterHome)}
              className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft size={18} />
              Volver
            </button>
          </div>
        )}
        <main
          className={`min-h-0 flex-1 bg-transparent ${
            isImmersiveSection
              ? "flex flex-col overflow-y-auto overscroll-y-contain px-4 pt-4 pb-4"
              : "overflow-y-auto overscroll-y-contain px-4 pt-4 pb-4"
          }`}
        >
          <Outlet />
        </main>
        {!isImmersiveSection && <MasterBottomNav />}
      </div>
    );
  }

  return (
    <div className="flex min-h-[100svh] w-full max-w-full bg-transparent">
      <MasterSidebar />
      <header
        className={`fixed ${expanded ? "left-64" : "left-14"} right-0 top-0 z-30 flex h-16 items-center justify-end border-b border-border bg-background px-4 transition-[left] duration-200 md:px-8`}
      >
        <div className="flex items-center gap-2 md:gap-3">
          <div className="hidden text-right md:block">
            <p className="text-sm font-medium text-foreground">
              {user?.nombre || user?.username || "Usuario"}
            </p>
            <p className="text-xs text-muted-foreground">{user?.rol ?? "sin rol"}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate(paths.masterProfile)}
            title="Ver perfil"
            className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-medium text-foreground transition-colors hover:bg-card md:h-10 md:w-10"
          >
            {photoUrl ? (
              <img src={photoUrl} alt="perfil" loading="lazy" className="h-full w-full object-cover" />
            ) : (
              (user?.nombre?.[0] ?? user?.username?.[0] ?? "U").toUpperCase()
            )}
          </button>
        </div>
      </header>
      <main
        className={`flex-none min-w-0 ${expanded ? "ml-64 w-[calc(100%-16rem)]" : "ml-14 w-[calc(100%-3.5rem)]"} bg-transparent transition-[margin-left,width] duration-200 ${
          isImmersiveSection
            ? "pt-16 h-[100svh] flex flex-col overflow-y-auto overscroll-y-contain px-4 pb-4 md:px-6 md:pb-6"
            : "pt-[88px] px-4 pb-4 md:px-6 md:pb-6 overflow-x-hidden"
        }`}
      >
        <Outlet />
      </main>
    </div>
  );
}
