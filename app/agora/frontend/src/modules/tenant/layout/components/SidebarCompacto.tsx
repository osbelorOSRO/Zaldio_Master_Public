import { useRef, useState, useEffect } from "react";
import { useSidebar } from "@/context/SidebarContext";
import { NavLink, useLocation } from "react-router-dom";
import { Settings, ChevronDown } from "lucide-react";
import { useSession } from "@/context/SessionContext";
import { useMetaInboxUnread } from "@/modules/metaInbox/context/MetaInboxUnreadContext";
import {
  ROUTES,
  getTenantNavItems,
  getTenantSettingsNav,
  isSettingsPath,
  paths,
  type SettingsNavGroup,
} from "@/routing";

/** ¿Alguno de los items de este grupo corresponde a la ruta activa? */
function groupContainsPath(group: SettingsNavGroup, pathname: string): boolean {
  return group.subgroups.some((sg) => sg.items.some((item) => pathname.startsWith(item.to)));
}

export default function SidebarCompacto() {
  const location = useLocation();
  const { user } = useSession();
  const { hasUnreadThreads } = useMetaInboxUnread();
  const ctx = { features: user?.features, permisos: user?.permisos };
  const sidebarRef = useRef<HTMLElement>(null);

  const mainItems = getTenantNavItems(ctx);
  const settingsNav = getTenantSettingsNav(ctx);
  const isInSettings = isSettingsPath(location.pathname);

  const profileItem = ROUTES.find((r) => r.path === paths.profile)!;
  const ProfileIcon = profileItem.nav.icon!;

  const [settingsOpen, setSettingsOpen] = useState(isInSettings);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const group of settingsNav.groups) {
      initial[group.label] = groupContainsPath(group, location.pathname);
    }
    return initial;
  });
  const toggleGroup = (label: string) =>
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  const { expanded, setExpanded } = useSidebar();

  // Colapsar al hacer clic fuera del sidebar
  useEffect(() => {
    if (!expanded) return;
    const handler = (e: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [expanded, setExpanded]);

  // Colapsar al cambiar de ruta
  useEffect(() => {
    setExpanded(false);
  }, [location.pathname, setExpanded]);

  return (
    <aside
      ref={sidebarRef}
      className={`fixed left-0 top-16 z-30 flex h-[calc(100svh-4rem)] flex-col border-r border-border bg-background transition-[width] duration-200 ease-in-out overflow-hidden ${
        expanded ? "w-64" : "w-16"
      }`}
    >
      <nav className="flex-1 overflow-y-auto overflow-x-hidden">
        {/* Items principales */}
        {mainItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={true}
            title={label}
            className={({ isActive }) => {
              if (expanded) {
                return `flex h-14 items-center px-2 transition-colors ${
                  isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`;
              }

              return `flex h-14 items-center justify-center border-l-2 border-transparent transition-colors ${
                isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              }`;
            }}
          >
            {({ isActive }) => (
              <span
                className={`relative flex min-w-0 items-center transition-colors ${
                  expanded
                    ? `h-11 w-full rounded-xl px-4 ${isActive ? "bg-input" : "hover:bg-input"}`
                    : `h-11 w-11 justify-center rounded-full ${isActive ? "bg-input" : "hover:bg-input"}`
                }`}
              >
                {expanded && isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-1.5 top-2 bottom-2 w-1 rounded-full bg-primary"
                  />
                )}
                <span className={`relative flex ${expanded ? "h-9 w-9" : "h-full w-full"} shrink-0 items-center justify-center`}>
                  <Icon size={18} />
                  {to === paths.metaInbox && hasUnreadThreads && (
                    <span
                      className="absolute right-2.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-primary"
                      aria-label="Threads con mensajes sin leer"
                      title="Threads con mensajes sin leer"
                    />
                  )}
                </span>
                {expanded && <span className="truncate pr-4 text-sm font-medium whitespace-nowrap">{label}</span>}
              </span>
            )}
          </NavLink>
        ))}

        {/* Settings */}
        <button
          type="button"
          title="Settings"
          onClick={() => {
            if (!expanded) {
              setExpanded(true);
              setSettingsOpen(true);
            } else {
              setSettingsOpen((v) => !v);
            }
          }}
          className={`flex h-14 w-full items-center transition-colors ${
            expanded
              ? isInSettings
                ? "px-2 text-primary"
                : "px-2 text-muted-foreground hover:text-foreground"
              : isInSettings
                ? "justify-center border-l-2 border-transparent text-foreground"
                : "justify-center border-l-2 border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`flex min-w-0 items-center transition-colors ${
              expanded
                ? `h-11 w-full rounded-xl px-4 ${isInSettings ? "bg-input" : "hover:bg-input"}`
                : `h-11 w-11 justify-center rounded-full ${isInSettings ? "bg-input" : "hover:bg-input"}`
            }`}
          >
            {expanded && isInSettings && (
              <span
                aria-hidden="true"
                className="absolute left-1.5 top-2 bottom-2 w-1 rounded-full bg-primary"
              />
            )}
            <span className={`flex ${expanded ? "h-9 w-9" : "h-full w-full"} shrink-0 items-center justify-center`}>
              <Settings size={18} />
            </span>
            {expanded && (
              <>
                <span className="flex-1 text-left text-sm font-medium">Settings</span>
                <ChevronDown
                  size={14}
                  className={`mr-4 shrink-0 transition-transform duration-200 ${settingsOpen ? "rotate-180" : ""}`}
                />
              </>
            )}
          </span>
        </button>

        {/* Submenú Settings */}
        {expanded && settingsOpen && (
          <div className="border-l border-border ml-6">
            {settingsNav.groups.map((group) => {
              const GroupIcon = group.icon;
              const isGroupOpen = !!openGroups[group.label];
              return (
                <div key={group.label}>
                  <button
                    type="button"
                    title={group.label}
                    onClick={() => toggleGroup(group.label)}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <GroupIcon size={15} className="shrink-0" />
                    <span className="flex-1 truncate text-left">{group.label}</span>
                    <ChevronDown
                      size={13}
                      className={`shrink-0 transition-transform duration-200 ${isGroupOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isGroupOpen && (
                    <div className="border-l border-border ml-4">
                      {group.subgroups.map((subgroup, idx) => (
                        <div key={subgroup.label ?? `_flat-${idx}`}>
                          {subgroup.label && (
                            <div className="px-4 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground opacity-70">
                              {subgroup.label}
                            </div>
                          )}
                          {subgroup.items.map(({ to, icon: Icon, label }) => (
                            <NavLink
                              key={to}
                              to={to}
                              title={label}
                              className={({ isActive }) =>
                                `flex items-center gap-2.5 px-4 py-2 text-sm transition-colors ${
                                  isActive
                                    ? "text-foreground font-medium"
                                    : "text-muted-foreground hover:text-foreground"
                                }`
                              }
                            >
                              <Icon size={14} className="shrink-0" />
                              <span className="truncate">{label}</span>
                            </NavLink>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {settingsNav.rootItems.map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                title={label}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-4 py-2.5 text-sm transition-colors ${
                    isActive ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground"
                  }`
                }
              >
                <Icon size={15} className="shrink-0" />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </div>
        )}

        {/* Profile */}
        <NavLink
          to={profileItem.path}
          title={profileItem.nav.label!}
          className={({ isActive }) => {
            if (expanded) {
              return `flex h-14 items-center px-2 transition-colors ${
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`;
            }

            return `flex h-14 items-center justify-center border-l-2 border-transparent transition-colors ${
              isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            }`;
          }}
        >
          {({ isActive }) => (
            <span
              className={`relative flex min-w-0 items-center transition-colors ${
                expanded
                  ? `h-11 w-full rounded-xl px-4 ${isActive ? "bg-input" : "hover:bg-input"}`
                  : `h-11 w-11 justify-center rounded-full ${isActive ? "bg-input" : "hover:bg-input"}`
              }`}
            >
              {expanded && isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-1.5 top-2 bottom-2 w-1 rounded-full bg-primary"
                />
              )}
              <span className={`flex ${expanded ? "h-9 w-9" : "h-full w-full"} shrink-0 items-center justify-center`}>
                <ProfileIcon size={18} />
              </span>
              {expanded && <span className="truncate pr-4 text-sm font-medium whitespace-nowrap">{profileItem.nav.label}</span>}
            </span>
          )}
        </NavLink>
      </nav>
    </aside>
  );
}
