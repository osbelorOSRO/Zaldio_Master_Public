import apiClient from "@/lib/apiClient";
import { env } from "@/lib/env";

const API_URL = env.apiUrl;

export type SimplificaArtifactSummary = {
  textCatalogVersion: number;
  flowVersion: number;
  promptVersion: number;
  textCount: number;
  flowCount: number;
  promptCount: number;
};

export type SimplificaChannelStatus = {
  channel: string;
  simplifica_enabled: boolean;
  enabled_tramites: string[] | null;
  activeThreads: number;
};

export type SimplificaControlData = {
  artifacts: SimplificaArtifactSummary;
  channels: SimplificaChannelStatus[];
};

export const getSimplificaControlData = async (): Promise<SimplificaControlData> => {
  try {
    const response = await apiClient.get<SimplificaControlData>(
      `${API_URL}/api/panel/simplifica-control`,
    );
    return response.status === 200 ? (response as any).data ?? response : (response as any);
  } catch {
    // Endpoint aún no implementado — devolver datos vacíos como base.
    return {
      artifacts: { textCatalogVersion: 1, flowVersion: 1, promptVersion: 1, textCount: 0, flowCount: 0, promptCount: 0 },
      channels: [
        { channel: "WHATSAPP", simplifica_enabled: false, enabled_tramites: null, activeThreads: 0 },
        { channel: "META_PAGE", simplifica_enabled: false, enabled_tramites: null, activeThreads: 0 },
        { channel: "META_INSTAGRAM", simplifica_enabled: false, enabled_tramites: null, activeThreads: 0 },
        { channel: "FCA", simplifica_enabled: false, enabled_tramites: null, activeThreads: 0 },
      ],
    };
  }
};
