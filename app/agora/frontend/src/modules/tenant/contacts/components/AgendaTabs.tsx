import { ACTIVE_TAB_CLS, TABS, type TabKey } from "../constants";

interface Props {
  activeTab: TabKey;
  onChange: (tab: TabKey) => void;
}

export function AgendaTabs({ activeTab, onChange }: Props) {
  return (
    <div className="flex items-center border-b border-border overflow-x-auto">
      {TABS.map(({ key, label, Icon }) => {
        const active = activeTab === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition ${
              active
                ? ACTIVE_TAB_CLS
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            }`}
          >
            <Icon size={14} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
