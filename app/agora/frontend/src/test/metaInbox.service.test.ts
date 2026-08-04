import { vi, describe, it, expect, beforeEach } from "vitest";
import apiClient from "@/lib/apiClient";

vi.mock("@/lib/apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  getErrorMessage: (_error: unknown, fallback: string) => fallback,
  getErrorStatus: () => undefined,
}));

import {
  listMetaInboxThreads,
  listMetaInboxMessages,
  listMetaInboxAssignmentCandidates,
  sendMetaInboxText,
  updateMetaInboxContact,
  updateMetaInboxThreadControl,
  listMetaInboxContacts,
  createWhatsappContact,
  claimMetaInboxThread,
  releaseMetaInboxThread,
  assignMetaInboxThread,
  reopenMetaInboxThread,
} from "@/services/metaInbox.service";

const mock = apiClient as unknown as {
  get: ReturnType<typeof vi.fn>;
  post: ReturnType<typeof vi.fn>;
  patch: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

beforeEach(() => vi.clearAllMocks());

// ─── listMetaInboxThreads ─────────────────────────────────────────────────────

describe("listMetaInboxThreads", () => {
  it("GET /api/panel/threads y devuelve array", async () => {
    const threads = [{ sessionId: "s-1", contactName: "Juan" }];
    mock.get.mockResolvedValueOnce({ data: threads });
    const result = await listMetaInboxThreads();
    expect(result).toEqual(threads);
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("/api/panel/threads");
  });

  it("incluye limit, offset y filtros en la query string", async () => {
    mock.get.mockResolvedValueOnce({ data: [] });
    await listMetaInboxThreads({
      limit: 50,
      offset: 10,
      statusView: "OPEN",
      objectType: "WHATSAPP",
      assignmentView: "UNASSIGNED",
    });
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("limit=50");
    expect(url).toContain("offset=10");
    expect(url).toContain("statusView=OPEN");
    expect(url).toContain("objectType=WHATSAPP");
    expect(url).toContain("assignmentView=UNASSIGNED");
  });

  it("usa defaults limit=50 offset=0", async () => {
    mock.get.mockResolvedValueOnce({ data: [] });
    await listMetaInboxThreads();
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("limit=50");
    expect(url).toContain("offset=0");
  });

  it("lanza error si la respuesta falla", async () => {
    mock.get.mockRejectedValueOnce(new Error("network"));
    await expect(listMetaInboxThreads()).rejects.toThrow(
      "No se pudieron cargar las conversaciones",
    );
  });
});

// ─── listMetaInboxMessages ────────────────────────────────────────────────────

describe("listMetaInboxMessages", () => {
  it("GET mensajes de un thread por sessionId", async () => {
    const messages = [{ id: "m-1", content: "Hola" }];
    mock.get.mockResolvedValueOnce({ data: messages });
    const result = await listMetaInboxMessages("session-abc");
    expect(result).toEqual(messages);
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("session-abc");
    expect(url).toContain("includeSystem=false");
  });

  it("lanza error si la respuesta falla", async () => {
    mock.get.mockRejectedValueOnce(new Error("network"));
    await expect(listMetaInboxMessages("session-abc")).rejects.toThrow(
      "No se pudieron cargar los mensajes",
    );
  });
});

describe("listMetaInboxAssignmentCandidates", () => {
  it("GET /api/panel/threads/:sessionId/assignment-candidates", async () => {
    const candidates = [{ id: 9, username: "agent.9", displayName: "Agent Nine" }];
    mock.get.mockResolvedValueOnce({ data: candidates });
    const result = await listMetaInboxAssignmentCandidates("session-abc");
    expect(result).toEqual(candidates);
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("/session-abc/assignment-candidates");
  });
});

// ─── sendMetaInboxText ────────────────────────────────────────────────────────

describe("sendMetaInboxText", () => {
  it("POST con el texto y devuelve la respuesta del servidor", async () => {
    const data = { id: "msg-1", content: "Hola" };
    mock.post.mockResolvedValueOnce({ data });
    const result = await sendMetaInboxText("session-abc", "Hola");
    expect(result).toEqual(data);
    const [url, body] = mock.post.mock.calls[0] as [string, unknown];
    expect(url).toContain("/session-abc/send-text");
    expect(body).toEqual({ text: "Hola", idempotencyKey: undefined });
  });

  it("incluye idempotencyKey cuando se entrega", async () => {
    mock.post.mockResolvedValueOnce({ data: {} });
    await sendMetaInboxText("session-abc", "Hola", "key-1");
    const [, body] = mock.post.mock.calls[0] as [string, Record<string, unknown>];
    expect(body).toEqual({ text: "Hola", idempotencyKey: "key-1" });
  });

  it("lanza error si la respuesta falla", async () => {
    mock.post.mockRejectedValueOnce(new Error("network"));
    await expect(sendMetaInboxText("session-abc", "Hola")).rejects.toThrow(
      "No se pudo enviar el mensaje",
    );
  });
});

// ─── updateMetaInboxContact ───────────────────────────────────────────────────

describe("updateMetaInboxContact", () => {
  it("PATCH /api/panel/threads/:sessionId/contact", async () => {
    mock.patch.mockResolvedValueOnce({ data: { sessionId: "s-1" } });
    await updateMetaInboxContact("s-1", { displayName: "Juan Actualizado" });
    const [url, body] = mock.patch.mock.calls[0] as [string, unknown];
    expect(url).toContain("/s-1/contact");
    expect(body).toMatchObject({ displayName: "Juan Actualizado" });
  });
});

// ─── updateMetaInboxThreadControl ────────────────────────────────────────────

describe("updateMetaInboxThreadControl", () => {
  it("PATCH /api/panel/threads/:sessionId/control", async () => {
    mock.patch.mockResolvedValueOnce({ data: { sessionId: "s-1" } });
    await updateMetaInboxThreadControl("s-1", { threadStatus: "closed" });
    const url = mock.patch.mock.calls[0][0] as string;
    expect(url).toContain("/s-1/control");
  });
});

describe("claimMetaInboxThread", () => {
  it("POST /api/panel/threads/:sessionId/claim", async () => {
    mock.post.mockResolvedValueOnce({ data: { sessionId: "s-1", assignedUserId: 12 } });
    const result = await claimMetaInboxThread("s-1");
    expect(result.assignedUserId).toBe(12);
    const url = mock.post.mock.calls[0][0] as string;
    expect(url).toContain("/s-1/claim");
  });
});

describe("releaseMetaInboxThread", () => {
  it("POST /api/panel/threads/:sessionId/release", async () => {
    mock.post.mockResolvedValueOnce({ data: { sessionId: "s-1", assignedUserId: null } });
    const result = await releaseMetaInboxThread("s-1");
    expect(result.assignedUserId).toBeNull();
    const url = mock.post.mock.calls[0][0] as string;
    expect(url).toContain("/s-1/release");
  });
});

describe("assignMetaInboxThread", () => {
  it("POST /api/panel/threads/:sessionId/assign", async () => {
    mock.post.mockResolvedValueOnce({ data: { sessionId: "s-1", assignedUserId: 33 } });
    const result = await assignMetaInboxThread("s-1", 33);
    expect(result.assignedUserId).toBe(33);
    const [url, body] = mock.post.mock.calls[0] as [string, unknown];
    expect(url).toContain("/s-1/assign");
    expect(body).toEqual({ userId: 33 });
  });
});

// ─── listMetaInboxContacts ────────────────────────────────────────────────────

describe("listMetaInboxContacts", () => {
  it("GET /api/panel/threads/contacts con params por defecto", async () => {
    const data = { items: [], total: 0, limit: 50, offset: 0, hasNext: false };
    mock.get.mockResolvedValueOnce({ data });
    await listMetaInboxContacts();
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("/api/panel/threads/contacts");
    expect(url).toContain("limit=50");
    expect(url).toContain("offset=0");
  });

  it("agrega search a la query si se provee y no está vacío", async () => {
    mock.get.mockResolvedValueOnce({ data: { items: [], total: 0, limit: 50, offset: 0, hasNext: false } });
    await listMetaInboxContacts({ search: "Juan" });
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("search=Juan");
  });

  it("agrega objectType si no es ALL", async () => {
    mock.get.mockResolvedValueOnce({ data: { items: [], total: 0, limit: 50, offset: 0, hasNext: false } });
    await listMetaInboxContacts({ objectType: "WHATSAPP" });
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("objectType=WHATSAPP");
  });

  it("no agrega objectType si es ALL", async () => {
    mock.get.mockResolvedValueOnce({ data: { items: [], total: 0, limit: 50, offset: 0, hasNext: false } });
    await listMetaInboxContacts({ objectType: "ALL" });
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).not.toContain("objectType");
  });
});

// ─── createWhatsappContact ────────────────────────────────────────────────────

describe("createWhatsappContact", () => {
  it("POST /api/panel/threads/contacts/whatsapp y devuelve el contacto creado", async () => {
    const contact = {
      actorExternalId: "wa-123",
      objectType: "WHATSAPP",
      displayName: "Pedro García",
      firstName: null,
      lastName: null,
      phone: "+56912345678",
      rut: null,
      address: null,
      email: null,
      notes: null,
      city: null,
      region: null,
    };
    mock.post.mockResolvedValueOnce({ data: contact });
    const result = await createWhatsappContact({ phone: "+56912345678", displayName: "Pedro García" });
    expect(result.phone).toBe("+56912345678");
    const url = mock.post.mock.calls[0][0] as string;
    expect(url).toContain("/contacts/whatsapp");
  });

  it("lanza error si la creación falla", async () => {
    mock.post.mockRejectedValueOnce(new Error("network"));
    await expect(createWhatsappContact({ phone: "+56999999999" })).rejects.toThrow(
      "No se pudo crear el contacto WhatsApp",
    );
  });
});

// ─── reopenMetaInboxThread ────────────────────────────────────────────────────

describe("reopenMetaInboxThread", () => {
  it("POST /meta-inbox/threads/:sessionId/reopen y devuelve el thread", async () => {
    const thread = { sessionId: "s-1", status: "open" };
    mock.post.mockResolvedValueOnce({ data: thread });
    const result = await reopenMetaInboxThread("s-1");
    expect(result.sessionId).toBe("s-1");
    const url = mock.post.mock.calls[0][0] as string;
    expect(url).toContain("/s-1/reopen");
  });

  it("lanza error si la respuesta falla", async () => {
    mock.post.mockRejectedValueOnce(new Error("network"));
    await expect(reopenMetaInboxThread("s-1")).rejects.toThrow(
      "No se pudo abrir una nueva atencion",
    );
  });
});
