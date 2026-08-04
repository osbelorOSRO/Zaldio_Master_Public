import { Shortcut } from '../types/shortcut';
import apiClient, { getErrorMessage } from '@/lib/apiClient';

import { env } from "@/lib/env";
const API_URL = `${env.apiUrl}/api/panel/shortcuts`;

export async function fetchShortcuts(): Promise<Shortcut[]> {
  try {
    const response = await apiClient.get<Shortcut[]>(API_URL);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Error al obtener atajos'));
  }
}

export async function fetchShortcut(uuid: string): Promise<Shortcut> {
  try {
    const response = await apiClient.get<Shortcut>(`${API_URL}/${uuid}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Atajo no encontrado'));
  }
}

export async function createShortcut(data: Omit<Shortcut, 'uuid'>): Promise<Shortcut> {
  try {
    const response = await apiClient.post<Shortcut>(API_URL, data);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Error al crear atajo'));
  }
}

export async function updateShortcut(uuid: string, data: Partial<Omit<Shortcut, 'uuid'>>): Promise<Shortcut> {
  try {
    const response = await apiClient.put<Shortcut>(`${API_URL}/${uuid}`, data);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Error al actualizar atajo'));
  }
}

export async function deleteShortcut(uuid: string): Promise<{ message: string }> {
  try {
    const response = await apiClient.delete<{ message: string }>(`${API_URL}/${uuid}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Error al eliminar atajo'));
  }
}
