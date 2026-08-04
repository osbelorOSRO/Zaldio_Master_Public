type RuntimeConfig = {
  apiUrl?: string;
  wsUrl?: string;
  mediaUrl?: string;
  waPublicUrl?: string;
  appScope?: string;
};

const trimTrailingSlash = (value?: string | null): string | undefined => {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\/+$/, "");
};

const runtimeConfig = (): RuntimeConfig => {
  if (typeof window === "undefined") return {};
  return window.__AGORA_RUNTIME_CONFIG__ || {};
};

const fromImportMeta = (key: string): string | undefined =>
  trimTrailingSlash((import.meta.env as Record<string, string | undefined>)[key]);

const wsSameOrigin = (): string | undefined => {
  if (typeof window === "undefined") return undefined;
  const { protocol, host } = window.location;
  const wsProtocol = protocol === "https:" ? "wss:" : "ws:";
  return `${wsProtocol}//${host}`;
};

const resolveUrl = (
  runtimeValue: string | undefined,
  importMetaKey: string,
  fallback?: () => string | undefined,
): string | undefined => {
  return (
    trimTrailingSlash(runtimeValue) ||
    fromImportMeta(importMetaKey) ||
    fallback?.()
  );
};

export const env = {
  apiUrl: resolveUrl(runtimeConfig().apiUrl, "VITE_API_URL", () => ""),
  wsUrl: resolveUrl(runtimeConfig().wsUrl, "VITE_WEBSOCKET_URL", wsSameOrigin),
  mediaUrl: resolveUrl(runtimeConfig().mediaUrl, "VITE_MEDIA_BASE_URL"),
  waPublicUrl: resolveUrl(runtimeConfig().waPublicUrl, "VITE_WA_PUBLIC_URL"),
  appScope:
    runtimeConfig().appScope ||
    (import.meta.env as Record<string, string | undefined>).VITE_APP_SCOPE ||
    "tenant",
} as const;
