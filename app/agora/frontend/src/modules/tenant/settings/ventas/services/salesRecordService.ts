import apiClient from "@/lib/apiClient";
import type {
  SaleRecord,
  SaleMonthlyPoints,
  Offer,
  PriceLevel,
  CreateSaleDto,
  ModalidadVenta,
  WonLeadOption,
} from "../types/salesRecord";
import { env } from "@/lib/env";

const API_URL = env.apiUrl;
const SALES_API = `${API_URL}/api/panel/sales`;

// ─── Ventas ───────────────────────────────────────────────────────────────────

export const obtenerVentas = async (year?: number, month?: number): Promise<SaleRecord[]> => {
  const params = new URLSearchParams();
  if (year !== undefined) params.set("year", String(year));
  if (month !== undefined) params.set("month", String(month));
  const q = params.toString();
  const res = await apiClient.get(`${SALES_API}${q ? `?${q}` : ""}`);
  return res.data;
};

export interface BulkImportResult {
  total: number;
  inserted: number;
  errors: Array<{ index: number; error: string }>;
}

export const importarVentasCSV = async (
  file: File,
): Promise<BulkImportResult> => {
  const text = await file.text();
  const lines = text.split("\n").flatMap((l) => {
    const trimmed = l.trim();
    return trimmed ? [trimmed] : [];
  });
  if (lines.length < 2) throw new Error("El archivo no tiene datos");

  const MODALITY_MAP: Record<string, ModalidadVenta> = {
    "POST A POST": "POST_A_POST",
    POST_A_POST: "POST_A_POST",
    "PRE A POST": "PRE_A_POST",
    PRE_A_POST: "PRE_A_POST",
    ALTA: "ALTA",
    SALTA: "SALTA",
  };

  const parseFecha = (raw: string): string => {
    // acepta DD-MM-YY o DD-MM-YYYY o DD/MM/YY o DD/MM/YYYY
    const parts = raw.split(/[-/]/);
    if (parts.length !== 3) throw new Error(`Fecha inválida: ${raw}`);
    const [dd, mm, yy] = parts;
    const year = yy.length === 2 ? `20${yy}` : yy;
    return `${year}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  };

  // normalizar cabecera para tolerar mayúsculas y typos (ej. "adress")
  const header = lines[0].split(",").map((h) =>
    h.trim().toLowerCase().replace(/^adress$/, "address"),
  );

  const records: CreateSaleDto[] = lines.slice(1).map((line, i) => {
    const cols = line.split(",").map((c) => c.trim());
    const get = (field: string) => cols[header.indexOf(field)] ?? "";

    const rawModality = get("modality").toUpperCase();
    const modality = MODALITY_MAP[rawModality];
    if (!modality)
      throw new Error(
        `Fila ${i + 2}: modalidad desconocida "${get("modality")}"`,
      );

    return {
      fecha: parseFecha(get("fecha")),
      run: get("run"),
      full_name: get("full_name"),
      phone: get("phone"),
      address: get("address"),
      city: get("city"),
      province: get("province"),
      country: get("country"),
      contract_number: get("contract_number"),
      modality,
      offers_code: get("offers_code"),
    };
  });

  const res = await apiClient.post(
    `${SALES_API}/bulk`,
    { records },
  );
  return res.data;
};

export const buscarLeadsGanados = async (q: string): Promise<WonLeadOption[]> => {
  if (!q || q.trim().length < 2) return [];
  const res = await apiClient.get(`${SALES_API}/leads-search`, {
    params: { q },
  });
  return res.data;
};

export const cerrarLead = async (sessionId: string): Promise<void> => {
  await apiClient.patch(`${SALES_API}/leads/${sessionId}/close`, {});
};

export const crearVenta = async (dto: CreateSaleDto): Promise<SaleRecord> => {
  const res = await apiClient.post(`${SALES_API}`, dto);
  return res.data;
};

export const actualizarVenta = async (
  id: number,
  dto: Partial<Pick<SaleRecord, "run" | "full_name" | "phone" | "address" | "city" | "province" | "country" | "contract_number" | "seller_user_id">>,
): Promise<SaleRecord> => {
  const res = await apiClient.patch(`${SALES_API}/${id}`, dto);
  return res.data;
};

export const eliminarVenta = async (id: number): Promise<void> => {
  await apiClient.delete(`${SALES_API}/${id}`);
};

// ─── Puntos mensuales ─────────────────────────────────────────────────────────

export const obtenerPuntosMes = async (
  year: number,
  month: number,
): Promise<SaleMonthlyPoints> => {
  const res = await apiClient.get(`${SALES_API}/monthly-points/${year}/${month}`);
  return res.data;
};

// ─── Catálogo de ofertas ──────────────────────────────────────────────────────

export const obtenerCatalogo = async (): Promise<Offer[]> => {
  const res = await apiClient.get(`${SALES_API}/catalog`);
  return res.data;
};

export const crearOferta = async (dto: {
  code: string;
  modality: ModalidadVenta;
  level: number;
  points: number;
}): Promise<Offer> => {
  const res = await apiClient.post(`${SALES_API}/catalog`, dto);
  return res.data;
};

export const actualizarOferta = async (
  id: number,
  dto: { level?: number; points?: number },
): Promise<Offer> => {
  const res = await apiClient.patch(`${SALES_API}/catalog/${id}`, dto);
  return res.data;
};

export const eliminarOferta = async (id: number): Promise<void> => {
  await apiClient.delete(`${SALES_API}/catalog/${id}`);
};

// ─── Matriz de precios ────────────────────────────────────────────────────────

export const obtenerMatrizPrecios = async (): Promise<PriceLevel[]> => {
  const res = await apiClient.get(`${SALES_API}/price-matrix`);
  return res.data;
};

export const crearPrecioNivel = async (dto: {
  level: number;
  range: number;
  price: number;
}): Promise<PriceLevel> => {
  const res = await apiClient.post(`${SALES_API}/price-matrix`, dto);
  return res.data;
};

export const actualizarPrecioNivel = async (
  id: number,
  dto: { price?: number },
): Promise<PriceLevel> => {
  const res = await apiClient.patch(`${SALES_API}/price-matrix/${id}`, dto);
  return res.data;
};

export const eliminarPrecioNivel = async (id: number): Promise<void> => {
  await apiClient.delete(`${SALES_API}/price-matrix/${id}`);
};
