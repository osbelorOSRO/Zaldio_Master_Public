import type { IntegrationType } from "@/services/integrationConfig.service";

export type Channel = { type: IntegrationType; label: string; description: string };

export const CHANNELS: Channel[] = [
  { type: "WHATSAPP",      label: "WhatsApp",   description: "Canal WhatsApp vía Baileys (wa-backend)" },
  { type: "META_PAGE",     label: "Fanpage",     description: "Mensajes entrantes desde la Fan Page de Facebook" },
  { type: "META_INSTAGRAM",label: "Instagram",  description: "Mensajes directos de Instagram (misma conexión Meta)" },
  { type: "FCA",           label: "Marketplace", description: "Facebook Marketplace vía fb-go (transporte MQTT)" },
];
