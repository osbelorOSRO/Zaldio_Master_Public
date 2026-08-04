import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ThreadItem } from "@/modules/metaInbox/components/ThreadItem";
import type { MetaInboxThread } from "@/types/metaInbox";

const makeThread = (overrides: Partial<MetaInboxThread> = {}): MetaInboxThread => ({
  sessionId: "sess-1",
  actorExternalId: "56912345678@s.whatsapp.net",
  objectType: "WHATSAPP",
  sourceChannel: "WHATSAPP",
  threadStatus: "OPEN",
  attentionMode: "BOT",
  threadStage: "LEAD",
  displayName: "Ana García",
  firstName: "Ana",
  lastName: "García",
  phone: "+56912345678",
  rut: null,
  address: null,
  email: null,
  notes: null,
  city: null,
  region: null,
  comuna: null,
  lastMessageText: "Hola, ¿me pueden ayudar?",
  lastDirection: "INBOUND",
  lastMessageAt: "2026-05-29T12:00:00Z",
  ...overrides,
});

const noop = () => {};
const defaultProps = {
  active: false,
  nowTick: Date.now(),
  onSelect: noop,
  onViewDetail: noop,
};

describe("ThreadItem", () => {
  it("muestra el displayName cuando es útil", () => {
    render(<ThreadItem thread={makeThread()} {...defaultProps} />);
    expect(screen.getByText("Ana García")).toBeInTheDocument();
  });

  it("muestra el último mensaje", () => {
    render(<ThreadItem thread={makeThread()} {...defaultProps} />);
    expect(screen.getByText("Hola, ¿me pueden ayudar?")).toBeInTheDocument();
  });

  it("muestra '(sin texto)' cuando lastMessageText es null", () => {
    render(<ThreadItem thread={makeThread({ lastMessageText: null })} {...defaultProps} />);
    expect(screen.getByText("(sin texto)")).toBeInTheDocument();
  });

  it("llama onSelect con un solo click en el hilo", () => {
    const onSelect = vi.fn();
    render(<ThreadItem thread={makeThread()} {...defaultProps} onSelect={onSelect} />);
    fireEvent.click(screen.getByText("Ana García"));
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("llama onSelect al hacer doble click en el hilo", () => {
    const onSelect = vi.fn();
    render(<ThreadItem thread={makeThread()} {...defaultProps} onSelect={onSelect} />);
    fireEvent.doubleClick(screen.getByText("Ana García"));
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("llama onViewDetail al hacer click en el botón 'Ver detalle'", () => {
    const onViewDetail = vi.fn();
    render(<ThreadItem thread={makeThread()} {...defaultProps} onViewDetail={onViewDetail} />);
    fireEvent.click(screen.getByLabelText("Ver detalle"));
    expect(onViewDetail).toHaveBeenCalledOnce();
  });

  it("muestra el título del marketplace para threads de Facebook con metadata", () => {
    const thread = makeThread({
      objectType: "FACEBOOK",
      metadata: { marketplace: { title: "Sofá 3 plazas" } },
    });
    render(<ThreadItem thread={thread} {...defaultProps} />);
    expect(screen.getByText("Sofá 3 plazas")).toBeInTheDocument();
  });

  it("no muestra marketplace para threads sin metadata de marketplace", () => {
    const thread = makeThread({ objectType: "FACEBOOK", metadata: {} });
    render(<ThreadItem thread={thread} {...defaultProps} />);
    expect(screen.queryByText("Sofá 3 plazas")).not.toBeInTheDocument();
  });

  it("usa el actorExternalId como fallback cuando displayName es 'nuevo' y no hay phone", () => {
    const thread = makeThread({
      displayName: "Nuevo",
      phone: null,
      actorExternalId: "56987654321@s.whatsapp.net",
    });
    render(<ThreadItem thread={thread} {...defaultProps} />);
    // compactActorId extrae el número del JID cuando phone es null
    expect(screen.getByText("56987654321")).toBeInTheDocument();
  });

  it("muestra el badge de mensajes no leídos cuando unreadCount es mayor a cero", () => {
    render(<ThreadItem thread={makeThread()} unreadCount={3} {...defaultProps} />);
    expect(screen.getByLabelText("3 mensajes sin leer")).toBeInTheDocument();
  });
});
