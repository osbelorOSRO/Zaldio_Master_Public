import apiClient, { getErrorMessage } from "@/lib/apiClient";
import { env } from "@/lib/env";
import type {
  Posteo,
  CreatePosteoDto,
  UpdatePosteoDto,
  ImagenGaleria,
} from "../types";

const BASE = `${env.apiUrl}/social-postings`;
const MEDIA = `${env.apiUrl}/media`;

// ── Calendario ────────────────────────────────────────────────────────────

export const getCalendario = async (mes: string): Promise<Posteo[]> => {
  try {
    const response = await apiClient.get<Posteo[]>(`${BASE}/calendario?mes=${mes}`);
    return response.data ?? [];
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar el calendario"));
  }
};

export const crearPosteo = async (dto: CreatePosteoDto): Promise<Posteo> => {
  try {
    const response = await apiClient.post<Posteo>(BASE, dto);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al crear el posteo"));
  }
};

export const actualizarPosteo = async (
  id: number,
  dto: UpdatePosteoDto,
): Promise<Posteo> => {
  try {
    const response = await apiClient.patch<Posteo>(`${BASE}/${id}`, dto);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al actualizar el posteo"));
  }
};

export const eliminarPosteo = async (id: number): Promise<void> => {
  try {
    await apiClient.delete(`${BASE}/${id}`);
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al eliminar el posteo"));
  }
};

// ── Galería de imágenes ───────────────────────────────────────────────────

export const getGaleria = async (): Promise<ImagenGaleria[]> => {
  try {
    const response = await apiClient.get<ImagenGaleria[]>(`${MEDIA}/galeria-ofertas`);
    return response.data ?? [];
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar la galería"));
  }
};

export const subirImagenes = async (
  files: File[],
): Promise<ImagenGaleria[]> => {
  const formData = new FormData();
  files.forEach((f) => formData.append("files", f));

  try {
    const response = await apiClient.post<ImagenGaleria[]>(`${MEDIA}/galeria-ofertas`, formData);
    return response.data ?? [];
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al subir las imágenes"));
  }
};

export const eliminarImagenGaleria = async (id: number): Promise<void> => {
  try {
    await apiClient.delete(`${MEDIA}/galeria-ofertas/${id}`);
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al eliminar la imagen"));
  }
};
