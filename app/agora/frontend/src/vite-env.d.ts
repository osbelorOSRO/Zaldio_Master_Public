/// <reference types="vite/client" />

interface Window {
  __AGORA_RUNTIME_CONFIG__?: {
    apiUrl?: string;
    wsUrl?: string;
    mediaUrl?: string;
    waPublicUrl?: string;
    appScope?: string;
  };
}
