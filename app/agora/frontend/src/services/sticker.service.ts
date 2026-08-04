import apiClient, { getErrorMessage } from "@/lib/apiClient";
import { env } from "@/lib/env";

export interface StickerItem {
  name: string;
  url: string;
}

export async function fetchStickers(): Promise<StickerItem[]> {
  try {
    const response = await apiClient.get<StickerItem[]>(`${env.apiUrl}/stickers`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al cargar stickers"));
  }
}

export async function sendSticker(
  sessionId: string,
  url: string,
  idempotencyKey?: string,
): Promise<{ externalEventId?: string; occurredAt?: string }> {
  try {
    const response = await apiClient.post<{ externalEventId?: string; occurredAt?: string }>(
      `${env.apiUrl}/api/panel/threads/${sessionId}/send-sticker`,
      { url, idempotencyKey },
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al enviar sticker"));
  }
}
