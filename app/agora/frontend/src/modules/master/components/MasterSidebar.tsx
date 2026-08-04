import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronDown, Settings } from "lucide-react";
import { useSidebar } from "@/context/SidebarContext";
import {
  ROUTES,
  getMasterNavItems,
  getMasterSettingsItems,
  isMasterSettingsPath,
  paths,
} from "@/routing";

export default function MasterSidebar() {
  const location = useLocation();
  const sidebarRef = useRef<HTMLElement>(null);
  const { expanded, setExpanded, toggle } = useSidebar();

  const mainItems = getMasterNavItems().filter((item) => item.to !== paths.masterProfile);
  const settingsSubItems = getMasterSettingsItems();
  const isInSettings = isMasterSettingsPath(location.pathname);
  const [settingsOpenByUser, setSettingsOpenByUser] = useState(isInSettings);
  const [settingsClosedPath, setSettingsClosedPath] = useState<string | null>(null);
  const settingsOpen = isInSettings ? settingsClosedPath !== location.pathname : settingsOpenByUser;

  const profileItem = ROUTES.find((r) => r.path === paths.masterProfile)!;
  const ProfileIcon = profileItem.nav.icon!;

  useEffect(() => {
    if (!expanded) return;
    const handler = (event: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [expanded, setExpanded]);

  useEffect(() => {
    setExpanded(false);
  }, [location.pathname, setExpanded]);

  return (
    <aside
      ref={sidebarRef}
      className={`fixed left-0 top-0 z-40 flex h-[100svh] flex-col border-r border-border bg-background transition-[width] duration-200 ease-in-out overflow-hidden ${
        expanded ? "w-64" : "w-14"
      }`}
    >
      <button
        type="button"
        className={`flex h-16 shrink-0 items-center border-b border-border transition-[width] duration-200 ${expanded ? "w-64 px-5" : "w-14 justify-center"}`}
        onClick={toggle}
      >
        <img src="/logo.svg" alt="Agora" width={36} height={36} className="shrink-0" />
      </button>

      <nav className="flex-1 overflow-y-auto overflow-x-hidden">
        {mainItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            title={label}
            className={({ isActive }) =>
              `flex h-14 items-center transition-colors ${
                isActive || location.pathname.startsWith(`${to}/`)
                  ? "border-l-[3px] border-primary text-primary"
                  : "border-l-2 border-transparent text-muted-foreground hover:bg-card hover:text-foreground"
              }`
            }
          >
            <span className="flex w-14 shrink-0 items-center justify-center">
              <Icon size={20} />
            </span>
            {expanded && <span className="text-sm font-medium whitespace-nowrap pr-4">{label}</span>}
          </NavLink>
        ))}

        <button
          type="button"
          title="Settings"
          onClick={() => {
            if (!expanded) {
              setExpanded(true);
              setSettingsClosedPath(null);
              setSettingsOpenByUser(true);
            } else {
              if (isInSettings) {
                setSettingsClosedPath((current) => current === location.pathname ? null : location.pathname);
              } else {
                setSettingsOpenByUser((value) => !value);
              }
            }
          }}
          className={`flex h-14 w-full items-center transition-colors ${
            isInSettings
              ? "border-l-[3px] border-primary text-primary"
              : "border-l-2 border-transparent text-muted-foreground hover:bg-card hover:text-foreground"
          }`}
        >
          <span className="flex w-14 shrink-0 items-center justify-center">
            <Settings size={20} />
          </span>
          {expanded && (
            <>
              <span className="flex-1 text-left text-sm font-medium">Settings</span>
              <ChevronDown
                size={14}
                className={`mr-4 shrink-0 transition-transform duration-200 ${
                  settingsOpen ? "rotate-180" : ""
                }`}
              />
            </>
          )}
        </button>

        {expanded && settingsOpen && (
          <div className="ml-6 border-l border-border">
            {settingsSubItems.map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-4 py-2.5 text-sm transition-colors ${
                    isActive || location.pathname.startsWith(`${to}/`)
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`
                }
              >
                <Icon size={15} className="shrink-0" />
                {label}
              </NavLink>
            ))}
          </div>
        )}

        <NavLink
          to={profileItem.path}
          title={profileItem.nav.label!}
          className={({ isActive }) =>
            `flex h-14 items-center transition-colors ${
              isActive
                ? "border-l-[3px] border-primary text-primary"
                : "border-l-2 border-transparent text-muted-foreground hover:bg-card hover:text-foreground"
            }`
          }
        >
          <span className="flex w-14 shrink-0 items-center justify-center">
            <ProfileIcon size={20} />
          </span>
          {expanded && (
            <span className="text-sm font-medium whitespace-nowrap pr-4">
              {profileItem.nav.label}
            </span>
          )}
        </NavLink>
      </nav>
    </aside>
  );
}
