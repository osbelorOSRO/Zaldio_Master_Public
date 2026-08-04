import React from "react";

interface Props {
  items: { label: string; value: number }[];
}

export const StatsSummaryBar: React.FC<Props> = ({ items }) => (
  <div className="flex gap-6 border-b border-border pb-4">
    {items.map((item, index) => (
      <div key={item.label} className={index > 0 ? "border-l border-border pl-6" : undefined}>
        <p className="text-xs text-muted-foreground">{item.label}</p>
        <p className="mt-0.5 text-3xl font-black text-foreground">{item.value}</p>
      </div>
    ))}
  </div>
);
