import { Pencil, Trash2 } from "lucide-react";
import type { Offer } from "@/types/offers";
import { bool, COLUMNS, tipoBadge, type ColKey } from "../shared";

const formatPrice = (value: number | string | null) =>
  value ? `$${Number(value).toLocaleString("es-CL")}` : "—";

export function OffersTable({
  rows,
  loading,
  vis,
  deleting,
  onEdit,
  onDelete,
  onImageOpen,
}: {
  rows: Offer[];
  loading: boolean;
  vis: (key: ColKey) => boolean;
  deleting: string | null;
  onEdit: (row: Offer) => void;
  onDelete: (codigo: string) => void;
  onImageOpen: (image: { url: string; nombre: string | null }) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card scrollbar-custom">
      {loading ? (
        <p className="px-4 py-8 text-xs text-muted-foreground">Cargando...</p>
      ) : (
        <table className="min-w-max w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {vis("codigo")        && <th className="px-4 py-3">codigo</th>}
              {vis("nombre")        && <th className="px-4 py-3">nombre</th>}
              {vis("tipo")          && <th className="px-4 py-3">tipo</th>}
              {vis("precio_base")   && <th className="px-4 py-3">precio_base</th>}
              {vis("precio_unico")  && <th className="px-4 py-3">precio_unico</th>}
              {vis("precio_normal") && <th className="px-4 py-3">precio_normal</th>}
              {vis("duracion")      && <th className="px-4 py-3">duracion</th>}
              {vis("lineas")        && <th className="px-4 py-3">lineas</th>}
              {vis("gigas")         && <th className="px-4 py-3">gigas</th>}
              {vis("minutos")       && <th className="px-4 py-3">minutos</th>}
              {vis("redes_libres")  && <th className="px-4 py-3">redes libres</th>}
              {vis("aplica_alta")        && <th className="px-4 py-3">aplica alta</th>}
              {vis("aplica_salta")       && <th className="px-4 py-3">aplica salta</th>}
              {vis("aplica_post_a_post") && <th className="px-4 py-3">aplica post→post</th>}
              {vis("aplica_pre_a_post")  && <th className="px-4 py-3">aplica pre→post</th>}
              {vis("roaming")       && <th className="px-4 py-3">roaming</th>}
              {vis("imagen")        && <th className="px-4 py-3">imagen</th>}
              {vis("url_archivo")   && <th className="px-4 py-3">url_archivo</th>}
              {vis("descripcion")   && <th className="px-4 py-3">descripcion</th>}
              {vis("acciones")      && <th className="pb-2" aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.codigo} className="transition hover:bg-muted/30">
                {vis("codigo")        && <td className="px-4 py-3 font-mono text-secondary-foreground whitespace-nowrap">{row.codigo}</td>}
                {vis("nombre")        && <td className="px-4 py-3 text-foreground whitespace-nowrap">{row.nombre ?? "—"}</td>}
                {vis("tipo")          && <td className="px-4 py-3 whitespace-nowrap">{tipoBadge(row.tipo)}</td>}
                {vis("precio_base")   && <td className="px-4 py-3 text-secondary-foreground whitespace-nowrap">{formatPrice(row.precio_base)}{row.precio_unico ? "/mes" : ""}</td>}
                {vis("precio_unico")  && <td className="px-4 py-3 whitespace-nowrap">{bool(row.precio_unico)}</td>}
                {vis("precio_normal") && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.precio_unico ? "No aplica" : formatPrice(row.precio_normal)}</td>}
                {vis("duracion")      && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.precio_unico ? "para siempre" : (row.duracion_precio ?? "—")}</td>}
                {vis("lineas")        && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.lineas ?? "—"}</td>}
                {vis("gigas")         && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.gigas ?? "—"}</td>}
                {vis("minutos")       && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.minutos ?? "—"}</td>}
                {vis("redes_libres")  && <td className="px-4 py-3 whitespace-nowrap">{bool(row.tiene_redes_libres)}</td>}
                {vis("aplica_alta")        && <td className="px-4 py-3 whitespace-nowrap">{bool(row.aplica_alta)}</td>}
                {vis("aplica_salta")       && <td className="px-4 py-3 whitespace-nowrap">{bool(row.aplica_salta)}</td>}
                {vis("aplica_post_a_post") && <td className="px-4 py-3 whitespace-nowrap">{bool(row.aplica_post_a_post)}</td>}
                {vis("aplica_pre_a_post")  && <td className="px-4 py-3 whitespace-nowrap">{bool(row.aplica_pre_a_post)}</td>}
                {vis("roaming")       && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.roaming ?? "—"}</td>}
                {vis("imagen")        && (
                  <td className="px-4 py-3">
                    {row.url_archivo
                      ? <img
                          src={row.url_archivo}
                          alt={row.codigo}
                          className="h-10 w-10 rounded object-cover border border-border cursor-zoom-in"
                          onDoubleClick={() => onImageOpen({ url: row.url_archivo!, nombre: row.nombre })}
                        />
                      : <span className="text-muted-foreground">—</span>}
                  </td>
                )}
                {vis("url_archivo")   && <td className="px-4 py-3 text-[11px] text-muted-foreground max-w-[180px] truncate" title={row.url_archivo ?? ""}>{row.url_archivo ?? "—"}</td>}
                {vis("descripcion")   && <td className="px-4 py-3 text-[11px] text-muted-foreground max-w-[220px] truncate" title={row.descripcion ?? ""}>{row.descripcion ?? "—"}</td>}
                {vis("acciones")      && (
                  <td className="px-4 py-3 flex items-center gap-2">
                    <button type="button" onClick={() => onEdit(row)} className="text-muted-foreground hover:text-primary transition-colors" title="Editar" aria-label="Editar">
                      <Pencil size={13} />
                    </button>
                    <button type="button" onClick={() => onDelete(row.codigo)} disabled={deleting === row.codigo} className="text-muted-foreground hover:text-destructive transition-colors" title="Eliminar" aria-label="Eliminar">
                      <Trash2 size={13} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length} className="py-8 text-center text-muted-foreground">Sin registros</td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
