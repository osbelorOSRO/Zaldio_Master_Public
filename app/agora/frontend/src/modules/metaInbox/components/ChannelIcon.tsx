import React from "react";
import { Globe, Camera, MessageCircle, ShoppingBag } from "lucide-react";

interface Props {
  objectType?: string;
  className?: string;
}

export const ChannelIcon: React.FC<Props> = ({ objectType, className }) => {
  const normalized = String(objectType || "").toUpperCase();
  if (normalized === "INSTAGRAM") return <Camera className={className} />;
  if (normalized === "WHATSAPP") return <MessageCircle className={className} />;
  if (normalized === "FACEBOOK") return <ShoppingBag className={className} />;
  return <Globe className={className} />;
};
