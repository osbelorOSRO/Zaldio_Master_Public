import apiClient from "@/lib/apiClient";
import { env } from "@/lib/env";
import type { CommissionPointTier, UpsertCommissionPointTierDto } from "../types/commissionPointTier";

const API_URL = env.apiUrl;

export const obtenerTramosPuntos = async (): Promise<CommissionPointTier[]> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/point-tiers`);
  return response.data;
};

export const crearTramoPuntos = async (
  dto: Pick<UpsertCommissionPointTierDto, "label" | "min_points" | "max_points" | "bonus_amount" | "active"> & {
    label: string;
    min_points: number;
    bonus_amount: number;
  },
): Promise<CommissionPointTier> => {
  const response = await apiClient.post(`${API_URL}/api/panel/remunerations/point-tiers`, dto);
  return response.data;
};

export const actualizarTramoPuntos = async (
  id: number,
  dto: UpsertCommissionPointTierDto,
): Promise<CommissionPointTier> => {
  const response = await apiClient.patch(`${API_URL}/api/panel/remunerations/point-tiers/${id}`, dto);
  return response.data;
};

export const eliminarTramoPuntos = async (id: number): Promise<void> => {
  await apiClient.delete(`${API_URL}/api/panel/remunerations/point-tiers/${id}`);
};
