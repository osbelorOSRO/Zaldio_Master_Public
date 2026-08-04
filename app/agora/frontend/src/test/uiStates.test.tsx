import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";

describe("shared UI states", () => {
  it("renders the default loading label", () => {
    render(<LoadingState />);

    expect(screen.getByText("Cargando...")).toBeInTheDocument();
  });

  it("accepts a custom loading label", () => {
    render(<LoadingState label="Cargando usuarios..." />);

    expect(screen.getByText("Cargando usuarios...")).toBeInTheDocument();
  });

  it("renders empty state content", () => {
    render(<EmptyState>No hay resultados.</EmptyState>);

    expect(screen.getByText("No hay resultados.")).toBeInTheDocument();
  });
});
