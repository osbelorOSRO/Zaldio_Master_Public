import apiClient, { getErrorMessage } from "@/lib/apiClient";
import type { CreateOfferInput, Offer, UpdateOfferInput } from "@/types/offers";

import { env } from "@/lib/env";
const API_URL = env.apiUrl;

export const listOffers = async (): Promise<Offer[]> => {
  try {
    const response = await apiClient.get<Offer[]>(`${API_URL}/api/panel/offers`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudieron cargar las ofertas"));
  }
};

export const createOffer = async (payload: CreateOfferInput): Promise<Offer> => {
  try {
    const response = await apiClient.post<Offer>(`${API_URL}/api/panel/offers`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al crear oferta"));
  }
};

export const updateOffer = async (codigo: string, payload: UpdateOfferInput): Promise<Offer> => {
  try {
    const response = await apiClient.patch<Offer>(
      `${API_URL}/api/panel/offers/${encodeURIComponent(codigo)}`,
      payload,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al actualizar oferta"));
  }
};

export const deleteOffer = async (codigo: string): Promise<void> => {
  try {
    await apiClient.delete(`${API_URL}/api/panel/offers/${encodeURIComponent(codigo)}`);
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al eliminar oferta"));
  }
};
