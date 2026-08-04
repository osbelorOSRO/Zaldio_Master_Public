import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { obtenerUsuarios } from "@/modules/tenant/settings/access/services/usuarioService";
import { MESES, type Tab } from "../constants";
import { useVentasRecords } from "./useVentasRecords";
import { useOffersCatalog } from "./useOffersCatalog";
import { usePriceMatrix } from "./usePriceMatrix";

/**
 * Composition root de la página de Ventas: registros de venta (useVentasRecords),
 * catálogo de ofertas (useOffersCatalog) y matriz de precios (usePriceMatrix).
 * `tab` gatilla qué query de catálogo/precios está `enabled`, por eso vive acá
 * junto con `vendedores` (lookup compartido, sin dominio propio).
 */
export function useVentasPage() {
  const [tab, setTab] = useState<Tab>("ventas");

  const { data: vendedores = [] } = useQuery({
    queryKey: ["ventas", "vendedores"],
    queryFn: obtenerUsuarios,
    staleTime: 5 * 60 * 1000,
  });

  const records = useVentasRecords();
  const catalog = useOffersCatalog(tab === "catalogo");
  const priceMatrix = usePriceMatrix(tab === "precios");

  const mesNombre = `${MESES[records.viewMonth - 1]} ${records.viewYear}`;

  return {
    tab,
    setTab,
    viewYear: records.viewYear,
    viewMonth: records.viewMonth,
    mesNombre,
    ventas: records.ventas,
    puntos: records.puntos,
    vendedores,
    editandoVentaId: records.editandoVentaId,
    formVenta: records.formVenta,
    setFormVenta: records.setFormVenta,
    modalVenta: records.modalVenta,
    setModalVenta: records.setModalVenta,
    nuevaVenta: records.nuevaVenta,
    setNuevaVenta: records.setNuevaVenta,
    cargandoVenta: records.cargandoVenta,
    guardandoVenta: records.guardandoVenta,
    importando: records.importando,
    resultadoImport: records.resultadoImport,
    setResultadoImport: records.setResultadoImport,
    csvInputRef: records.csvInputRef,
    catalogo: catalog.catalogo,
    editandoCatId: catalog.editandoCatId,
    formCat: catalog.formCat,
    setFormCat: catalog.setFormCat,
    precios: priceMatrix.precios,
    editandoPrecioId: priceMatrix.editandoPrecioId,
    formPrecio: priceMatrix.formPrecio,
    setFormPrecio: priceMatrix.setFormPrecio,
    goPrev: records.goPrev,
    goNext: records.goNext,
    handleEditVenta: records.handleEditVenta,
    handleCancelVenta: records.handleCancelVenta,
    handleGuardarVenta: records.handleGuardarVenta,
    handleEliminarVenta: records.handleEliminarVenta,
    handleCrearVenta: records.handleCrearVenta,
    handleImportCSV: records.handleImportCSV,
    handleAgregarCat: catalog.handleAgregarCat,
    handleEditCat: catalog.handleEditCat,
    handleCancelCat: catalog.handleCancelCat,
    handleGuardarCat: catalog.handleGuardarCat,
    handleEliminarCat: catalog.handleEliminarCat,
    handleAgregarPrecio: priceMatrix.handleAgregarPrecio,
    handleEditPrecio: priceMatrix.handleEditPrecio,
    handleCancelPrecio: priceMatrix.handleCancelPrecio,
    handleGuardarPrecio: priceMatrix.handleGuardarPrecio,
    handleEliminarPrecio: priceMatrix.handleEliminarPrecio,
  };
}
