import React from "react";
import { TABS, type Tab } from "../constants";

interface Props {
  activeTab: Tab;
  onChange: (tab: Tab) => void;
}

export const AdsTabs: React.FC<Props> = ({ activeTab, onChange }) => (
  <div className="flex border-b border-border">
    {TABS.map(({ key, label }) => (
      <button
        key={key}
        type="button"
        onClick={() => onChange(key)}
        className={`px-4 py-3 text-sm font-medium border-b-2 -mb-px transition ${
          activeTab === key
            ? "border-primary text-foreground"
            : "border-transparent text-muted-foreground hover:text-foreground"
        }`}
      >
        {label}
      </button>
    ))}
  </div>
);
