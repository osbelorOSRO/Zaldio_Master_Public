import React from "react";
import { Bot, Headset, Workflow } from "lucide-react";

interface Props {
  mode?: string;
  className?: string;
}

export const AttentionIcon: React.FC<Props> = ({ mode, className }) => {
  const normalized = String(mode || "").toUpperCase();
  if (normalized === "HUMAN") return <Headset className={className} />;
  if (normalized === "SYSTEM") return <Bot className={className} />;
  return <Workflow className={className} />;
};
