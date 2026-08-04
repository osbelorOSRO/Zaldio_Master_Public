import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AgentesPanel } from "@/modules/dashboard/components/AgentesPanel";
import type { AgentesResult } from "@/services/estadisticas.service";

const makeAgentes = (overrides: Partial<AgentesResult> = {}): AgentesResult => ({
  ventas_por_vendedor: [{ user_id: 1, nombre: "Oscar Beltran", count: 26 }],
  leads_por_agente: [{ user_id: 1, nombre: "Oscar Beltran", count: 10 }],
  ...overrides,
});

describe("AgentesPanel", () => {
  it("muestra mensaje de carga cuando loading=true", () => {
    render(<AgentesPanel agentes={null} loading={true} />);
    expect(screen.getByText("Cargando...")).toBeInTheDocument();
  });

  it("muestra ambos rankings con nombre y conteo", () => {
    render(<AgentesPanel agentes={makeAgentes()} loading={false} />);
    expect(screen.getByText("Ventas por vendedor")).toBeInTheDocument();
    expect(screen.getByText("Leads atendidos por agente")).toBeInTheDocument();
    expect(screen.getAllByText("Oscar Beltran")).toHaveLength(2);
    expect(screen.getByText("26")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
  });

  it("muestra 'Sin asignar' cuando el user_id es null", () => {
    render(
      <AgentesPanel
        agentes={makeAgentes({ ventas_por_vendedor: [{ user_id: null, nombre: null, count: 31 }] })}
        loading={false}
      />,
    );
    expect(screen.getByText("Sin asignar")).toBeInTheDocument();
  });

  it("muestra mensaje de 'sin datos' cuando el ranking está vacío", () => {
    render(<AgentesPanel agentes={makeAgentes({ leads_por_agente: [] })} loading={false} />);
    expect(screen.getByText("Sin datos en el período")).toBeInTheDocument();
  });

  it("muestra ambos rankings vacíos cuando agentes es null", () => {
    render(<AgentesPanel agentes={null} loading={false} />);
    expect(screen.getAllByText("Sin datos en el período")).toHaveLength(2);
  });
});
