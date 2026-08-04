import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AnunciosPanel } from "@/modules/dashboard/components/AnunciosPanel";
import type { AnunciosResult } from "@/services/estadisticas.service";

const makeAnuncios = (overrides: Partial<AnunciosResult> = {}): AnunciosResult => ({
  total_anuncios: 13,
  total_conversaciones_con_anuncio: 105,
  by_channel: [
    { canal: "WHATSAPP", anuncios: 6, conversaciones: 96 },
    { canal: "MARKETPLACE", anuncios: 7, conversaciones: 9 },
  ],
  ...overrides,
});

describe("AnunciosPanel", () => {
  it("muestra placeholders y mensaje de carga cuando loading=true", () => {
    render(<AnunciosPanel anuncios={null} loading={true} />);
    expect(screen.getAllByText("—")).toHaveLength(2);
    expect(screen.getByText("Cargando...")).toBeInTheDocument();
  });

  it("muestra mensaje vacío cuando no hay anuncios en el período", () => {
    render(<AnunciosPanel anuncios={makeAnuncios({ by_channel: [] })} loading={false} />);
    expect(screen.getByText("Sin anuncios asociados en el período")).toBeInTheDocument();
  });

  it("muestra los totales de anuncios y conversaciones", () => {
    render(<AnunciosPanel anuncios={makeAnuncios()} loading={false} />);
    expect(screen.getByText("13")).toBeInTheDocument();
    expect(screen.getByText("105")).toBeInTheDocument();
  });

  it("muestra el desglose por canal con etiquetas canónicas", () => {
    render(<AnunciosPanel anuncios={makeAnuncios()} loading={false} />);
    expect(screen.getByText("WhatsApp")).toBeInTheDocument();
    expect(screen.getByText("Marketplace")).toBeInTheDocument();
    expect(screen.getByText("6 anuncios · 96 conversaciones")).toBeInTheDocument();
  });

  it("usa el código de canal como fallback si no hay label conocido", () => {
    render(
      <AnunciosPanel
        anuncios={makeAnuncios({ by_channel: [{ canal: "OTRO", anuncios: 1, conversaciones: 2 }] })}
        loading={false}
      />,
    );
    expect(screen.getByText("OTRO")).toBeInTheDocument();
  });

  it("abre la tabla de detalle al hacer click en el ícono", () => {
    render(<AnunciosPanel anuncios={makeAnuncios()} loading={false} />);
    fireEvent.click(screen.getByTitle("Ver tabla"));
    expect(screen.getByText("Anuncios por canal")).toBeInTheDocument();
  });
});
