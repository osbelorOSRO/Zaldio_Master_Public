import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";

describe("Toaster", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  async function loadToast() {
    return import("@/components/toast");
  }

  it("renderiza un toast de éxito con role status", async () => {
    const { toast, Toaster } = await loadToast();
    render(<Toaster />);
    act(() => {
      toast.success("Todo bien");
    });
    await screen.findByText("Todo bien");
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("renderiza un toast de error con role alert", async () => {
    const { toast, Toaster } = await loadToast();
    render(<Toaster />);
    act(() => {
      toast.error("Algo falló");
    });
    await screen.findByText("Algo falló");
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("cierra el toast al hacer click en el botón de cerrar", async () => {
    const { toast, Toaster } = await loadToast();
    render(<Toaster />);
    act(() => {
      toast.success("Cerrable");
    });
    await screen.findByText("Cerrable");
    fireEvent.click(screen.getByLabelText("Cerrar notificación"));
    await waitFor(() => {
      expect(screen.queryByText("Cerrable")).not.toBeInTheDocument();
    });
  });

  it("apila varios toasts, el más reciente primero", async () => {
    const { toast, Toaster } = await loadToast();
    render(<Toaster />);
    act(() => {
      toast.success("Primero");
    });
    await screen.findByText("Primero");
    act(() => {
      toast.error("Segundo");
    });
    await screen.findByText("Segundo");
    const messages = screen.getAllByText(/Primero|Segundo/);
    expect(messages[0]).toHaveTextContent("Segundo");
    expect(messages[1]).toHaveTextContent("Primero");
  });

  it("no renderiza nada cuando no hay toasts activos", async () => {
    const { Toaster } = await loadToast();
    const { container } = render(<Toaster />);
    expect(container.querySelector(".toast-card")).not.toBeInTheDocument();
  });
});
