export const STATUS_VIEWS = ["OPEN", "ARCHIVED", "CLOSED"] as const;
export type StatusView = (typeof STATUS_VIEWS)[number];

export const THREAD_STATUS_OPTIONS = ["OPEN", "ARCHIVED", "CLOSED"] as const;
export const ATTENTION_MODE_OPTIONS = ["HUMAN", "SYSTEM", "SIMPLIFICA"] as const;
export const PROVIDER_OPTIONS = ["PAGE", "INSTAGRAM", "WHATSAPP", "FACEBOOK"] as const;

export const RENDERABLE_MEDIA = new Set(["audio", "image", "video", "document", "sticker"]);

export const LEAD_TYPE_OPTIONS = [
  { value: "DESCONOCIDO", label: "Desconocido" },
  { value: "LEAD", label: "Lead (de anuncio)" },
  { value: "ORGANICO", label: "Orgánico" },
] as const;

export const AGE_RANGE_OPTIONS = [
  { value: "NO_DEFINIDO", label: "Sin definir" },
  { value: "RANGO_18_24", label: "18 – 24" },
  { value: "RANGO_25_34", label: "25 – 34" },
  { value: "RANGO_35_44", label: "35 – 44" },
  { value: "RANGO_45_54", label: "45 – 54" },
  { value: "RANGO_55_64", label: "55 – 64" },
  { value: "RANGO_65_PLUS", label: "65+" },
] as const;

export const SEX_OPTIONS = [
  { value: "NO_IDENTIFICADO", label: "No identificado" },
  { value: "MASCULINO", label: "Masculino" },
  { value: "FEMENINO", label: "Femenino" },
] as const;

export const RESULT_OPTIONS = [
  { value: "EN_PROCESO", label: "En proceso" },
  { value: "GANADO", label: "Ganado" },
  { value: "PERDIDO", label: "Perdido" },
] as const;
