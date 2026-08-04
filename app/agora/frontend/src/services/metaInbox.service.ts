import apiClient, { getErrorMessage, getErrorStatus } from "@/lib/apiClient";
import { env } from "@/lib/env";
import type {
  CreateWhatsappContactInput,
  MetaInboxDirectoryContact,
  MetaInboxDirectoryContactsResponse,
  MetaInboxContactUpdate,
  MetaInboxMessage,
  MetaInboxThread,
  MetaInboxThreadControlUpdate,
  MetaInboxAssignmentView,
  MetaInboxAssignmentCandidate,
  WhatsappAdLeadStatsResponse,
  FcaMarketplaceLeadStatsResponse,
  SalesAnalysis,
  SalesAnalysisUpdate,
} from "@/types/metaInbox";

const API_URL = env.apiUrl;
const THREADS_API = `${API_URL}/api/panel/threads`;

export const listMetaInboxThreads = async (options: {
  limit?: number;
  offset?: number;
  statusView?: string;
  objectType?: string;
  attentionMode?: string;
  assignmentView?: MetaInboxAssignmentView;
} = {}): Promise<MetaInboxThread[]> => {
  const params = new URLSearchParams({
    limit: String(options.limit ?? 50),
    offset: String(options.offset ?? 0),
  });
  if (options.statusView) params.set("statusView", options.statusView);
  if (options.objectType) params.set("objectType", options.objectType);
  if (options.attentionMode) params.set("attentionMode", options.attentionMode);
  if (options.assignmentView) params.set("assignmentView", options.assignmentView);
  try {
    const response = await apiClient.get<MetaInboxThread[]>(`${THREADS_API}?${params.toString()}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudieron cargar las conversaciones"));
  }
};

export const listMetaInboxContacts = async (input: {
  search?: string;
  objectType?: string;
  limit?: number;
  offset?: number;
} = {}): Promise<MetaInboxDirectoryContactsResponse> => {
  const params = new URLSearchParams({
    limit: String(input.limit ?? 50),
    offset: String(input.offset ?? 0),
  });
  if (input.search?.trim()) params.set("search", input.search.trim());
  if (input.objectType && input.objectType !== "ALL") params.set("objectType", input.objectType);

  try {
    const response = await apiClient.get<MetaInboxDirectoryContactsResponse>(
      `${THREADS_API}/contacts?${params.toString()}`,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar la agenda"));
  }
};

export const createWhatsappContact = async (
  payload: CreateWhatsappContactInput,
): Promise<MetaInboxDirectoryContact> => {
  try {
    const response = await apiClient.post<MetaInboxDirectoryContact>(`${THREADS_API}/contacts/whatsapp`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo crear el contacto WhatsApp"));
  }
};

export const ensureWhatsappThread = async (actorExternalId: string): Promise<MetaInboxThread> => {
  try {
    const response = await apiClient.post<MetaInboxThread>(`${THREADS_API}/contacts/whatsapp/thread`, {
      actorExternalId,
    });
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo preparar el thread WhatsApp"));
  }
};

export const listMetaInboxMessages = async (
  sessionId: string,
  includeSystem = false,
): Promise<MetaInboxMessage[]> => {
  try {
    const response = await apiClient.get<MetaInboxMessage[]>(
      `${THREADS_API}/${encodeURIComponent(sessionId)}/messages?includeSystem=${includeSystem}`,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudieron cargar los mensajes"));
  }
};

export const listMetaInboxAssignmentCandidates = async (
  sessionId: string,
): Promise<MetaInboxAssignmentCandidate[]> => {
  try {
    const response = await apiClient.get<MetaInboxAssignmentCandidate[]>(
      `${THREADS_API}/${encodeURIComponent(sessionId)}/assignment-candidates`,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudieron cargar los candidatos"));
  }
};

export const getMetaInboxThreadAssignmentSettings = async (): Promise<
  import("@/modules/tenant/settings/types/settings").ThreadAssignmentSettings
> => {
  try {
    const response = await apiClient.get(`${THREADS_API}/thread-assignment`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo obtener la política de asignación"));
  }
};

export const getMetaInboxQueueSupervision = async (): Promise<
  import("@/types/metaInbox").QueueSupervisionSnapshot
> => {
  try {
    const response = await apiClient.get(`${THREADS_API}/supervision/queue`);
    return response.data;
  } catch (error) {
    if (getErrorStatus(error) === 403) {
      throw new Error("No tienes el permiso metricas_supervision");
    }
    throw new Error(getErrorMessage(error, "No se pudo cargar la supervisión de cola"));
  }
};

export const sendMetaInboxText = async (
  sessionId: string,
  text: string,
  idempotencyKey?: string,
) => {
  try {
    const response = await apiClient.post(`${THREADS_API}/${encodeURIComponent(sessionId)}/send-text`, {
      text,
      idempotencyKey,
    });
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo enviar el mensaje"));
  }
};

export const updateMetaInboxContact = async (sessionId: string, payload: MetaInboxContactUpdate) => {
  try {
    const response = await apiClient.patch(`${THREADS_API}/${encodeURIComponent(sessionId)}/contact`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo actualizar el contacto"));
  }
};

export const updateMetaInboxThreadControl = async (sessionId: string, payload: MetaInboxThreadControlUpdate) => {
  try {
    const response = await apiClient.patch(`${THREADS_API}/${encodeURIComponent(sessionId)}/control`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo actualizar el thread"));
  }
};

export const reopenMetaInboxThread = async (sessionId: string): Promise<MetaInboxThread> => {
  try {
    const response = await apiClient.post<MetaInboxThread>(`${THREADS_API}/${encodeURIComponent(sessionId)}/reopen`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo abrir una nueva atencion"));
  }
};

export const claimMetaInboxThread = async (sessionId: string): Promise<MetaInboxThread> => {
  try {
    const response = await apiClient.post<MetaInboxThread>(`${THREADS_API}/${encodeURIComponent(sessionId)}/claim`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo tomar el chat"));
  }
};

export const releaseMetaInboxThread = async (sessionId: string): Promise<MetaInboxThread> => {
  try {
    const response = await apiClient.post<MetaInboxThread>(`${THREADS_API}/${encodeURIComponent(sessionId)}/release`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo liberar el chat"));
  }
};

export const assignMetaInboxThread = async (
  sessionId: string,
  userId: number,
): Promise<MetaInboxThread> => {
  try {
    const response = await apiClient.post<MetaInboxThread>(`${THREADS_API}/${encodeURIComponent(sessionId)}/assign`, {
      userId,
    });
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo reasignar el chat"));
  }
};

export const updateWhatsappBlockStatus = async (payload: {
  action: "block" | "unblock";
  sessionId?: string;
  actorExternalId?: string;
  phone?: string | null;
}) => {
  try {
    const response = await apiClient.post(`${THREADS_API}/whatsapp/block-status`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo actualizar el bloqueo de WhatsApp"));
  }
};

export const listWhatsappAdLeadStats = async (): Promise<WhatsappAdLeadStatsResponse> => {
  try {
    const response = await apiClient.get<WhatsappAdLeadStatsResponse>(
      `${THREADS_API}/whatsapp/ad-leads/stats?limit=1000`,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar estadísticas de anuncios WhatsApp"));
  }
};

export const listFcaMarketplaceLeadStats = async (): Promise<FcaMarketplaceLeadStatsResponse> => {
  try {
    const response = await apiClient.get<FcaMarketplaceLeadStatsResponse>(
      `${THREADS_API}/fca/marketplace-leads/stats?limit=1000`,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar estadísticas de Marketplace Facebook"));
  }
};

export const sendMetaInboxMedia = async (
  sessionId: string,
  file: File,
  caption?: string,
  idempotencyKey?: string,
) => {
  const formData = new FormData();
  formData.append("file", file);
  if (caption?.trim()) formData.append("caption", caption.trim());
  if (idempotencyKey?.trim()) formData.append("idempotencyKey", idempotencyKey.trim());

  try {
    const response = await apiClient.post(`${THREADS_API}/${encodeURIComponent(sessionId)}/send-media`, formData);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo enviar el archivo"));
  }
};

export const getSalesAnalysis = async (sessionId: string): Promise<SalesAnalysis | null> => {
  try {
    const response = await apiClient.get<SalesAnalysis | null>(
      `${THREADS_API}/${encodeURIComponent(sessionId)}/sales-analysis`,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar el análisis de ventas"));
  }
};

export const upsertSalesAnalysis = async (sessionId: string, payload: SalesAnalysisUpdate): Promise<SalesAnalysis> => {
  try {
    const response = await apiClient.put<SalesAnalysis>(
      `${THREADS_API}/${encodeURIComponent(sessionId)}/sales-analysis`,
      payload,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo guardar el análisis de ventas"));
  }
};
