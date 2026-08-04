export type Offer = {
  codigo: string;
  nombre: string | null;
  precio_base: string | null;
  tipo: string | null;
  descripcion: string | null;
  lineas: number | null;
  aplica_alta: boolean | null;
  aplica_salta: boolean | null;
  aplica_post_a_post: boolean | null;
  aplica_pre_a_post: boolean | null;
  url_archivo: string | null;
  precio_normal: number | null;
  duracion_precio: string | null;
  gigas: number | null;
  minutos: string | null;
  tiene_redes_libres: boolean | null;
  roaming: string | null;
  precio_unico: boolean;
};

export type CreateOfferInput = {
  codigo: string;
  nombre?: string | null;
  precio_base?: number | null;
  tipo?: string | null;
  descripcion?: string | null;
  lineas?: number | null;
  aplica_alta?: boolean;
  aplica_salta?: boolean;
  aplica_post_a_post?: boolean;
  aplica_pre_a_post?: boolean;
  url_archivo?: string | null;
  precio_normal?: number | null;
  duracion_precio?: string | null;
  gigas?: number | null;
  minutos?: string | null;
  tiene_redes_libres?: boolean;
  roaming?: string | null;
  precio_unico?: boolean;
};

export type UpdateOfferInput = Partial<Omit<CreateOfferInput, 'codigo'>>;

export const TIPO_OPTIONS = ['individual', 'multilineas', 'adicional'] as const;
