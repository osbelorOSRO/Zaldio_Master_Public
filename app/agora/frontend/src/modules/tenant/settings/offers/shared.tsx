import type { CreateOfferInput, Offer } from "@/types/offers";

export const EMPTY_FORM: CreateOfferInput = {
  codigo: "",
  nombre: null,
  precio_base: null,
  tipo: null,
  descripcion: null,
  lineas: null,
  aplica_alta: false,
  aplica_salta: false,
  aplica_post_a_post: false,
  aplica_pre_a_post: false,
  url_archivo: null,
  precio_normal: null,
  duracion_precio: null,
  gigas: null,
  minutos: null,
  tiene_redes_libres: false,
  roaming: null,
  precio_unico: false,
};

export const inp = "w-full rounded border border-border bg-input px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none";
export const lbl = "block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-0.5";

export const COLUMNS = [
  { key: "codigo",        label: "Código",        locked: true },
  { key: "nombre",        label: "Nombre",        locked: false },
  { key: "tipo",          label: "Tipo",          locked: false },
  { key: "precio_base",   label: "Precio base",   locked: false },
  { key: "precio_unico",  label: "Precio único",  locked: false },
  { key: "precio_normal", label: "Precio normal", locked: false },
  { key: "duracion",      label: "Duración",      locked: false },
  { key: "lineas",        label: "Líneas",        locked: false },
  { key: "gigas",         label: "Gigas",         locked: false },
  { key: "minutos",       label: "Minutos",       locked: false },
  { key: "redes_libres",  label: "Redes libres",  locked: false },
  { key: "aplica_alta",        label: "Aplica alta",         locked: false },
  { key: "aplica_salta",       label: "Aplica salta",        locked: false },
  { key: "aplica_post_a_post", label: "Aplica post→post",    locked: false },
  { key: "aplica_pre_a_post",  label: "Aplica pre→post",     locked: false },
  { key: "roaming",       label: "Roaming",       locked: false },
  { key: "imagen",        label: "Imagen",        locked: false },
  { key: "url_archivo",   label: "URL archivo",   locked: false },
  { key: "descripcion",   label: "Descripción",   locked: false },
  { key: "acciones",      label: "Acciones",      locked: true },
] as const;
export type ColKey = (typeof COLUMNS)[number]["key"];

export const DEFAULT_COLS: Record<ColKey, boolean> = {
  codigo: true, nombre: true, tipo: true, precio_base: true, precio_unico: true,
  precio_normal: true, duracion: true, lineas: false, gigas: false, minutos: false,
  redes_libres: false, aplica_alta: false, aplica_salta: false,
  aplica_post_a_post: false, aplica_pre_a_post: false, roaming: false,
  imagen: true, url_archivo: false, descripcion: false, acciones: true,
};

export const toEditForm = (row: Offer): CreateOfferInput => ({
  codigo: row.codigo,
  nombre: row.nombre,
  precio_base: row.precio_base ? Number(row.precio_base) : null,
  tipo: row.tipo,
  descripcion: row.descripcion,
  lineas: row.lineas,
  aplica_alta: row.aplica_alta ?? false,
  aplica_salta: row.aplica_salta ?? false,
  aplica_post_a_post: row.aplica_post_a_post ?? false,
  aplica_pre_a_post: row.aplica_pre_a_post ?? false,
  url_archivo: row.url_archivo,
  precio_normal: row.precio_normal,
  duracion_precio: row.duracion_precio,
  gigas: row.gigas,
  minutos: row.minutos,
  tiene_redes_libres: row.tiene_redes_libres ?? false,
  roaming: row.roaming,
  precio_unico: row.precio_unico,
});

export const tipoBadge = (tipo: string | null) => {
  if (!tipo) return <span className="text-muted-foreground">—</span>;
  return <span className="rounded px-1.5 py-0.5 text-[10px] font-bold text-foreground bg-muted">{tipo}</span>;
};

export const bool = (val: boolean | null, colorTrue = "text-foreground") =>
  val === null ? <span className="text-muted-foreground">—</span>
    : <span className={val ? colorTrue : "text-muted-foreground"}>{val ? "sí" : "no"}</span>;

export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export const hasText = (text: string, query: string) => text.includes(query);
