import { describe, it, expect } from "vitest";
import {
  formatQueueAge,
  formatRelativeTs,
  getQueueAlertLevel,
  getQueueAgeMs,
  normalizeText,
  summarizeQueueAlerts,
  stageLabel,
  compactActorId,
} from "@/modules/metaInbox/utils";
import type { MetaInboxThread } from "@/types/metaInbox";

describe("formatRelativeTs", () => {
  it("devuelve vacío para valor nulo", () => {
    expect(formatRelativeTs(null)).toBe("");
    expect(formatRelativeTs(undefined)).toBe("");
  });

  it("devuelve 'hace 1 min' para timestamps recientes", () => {
    const ts = new Date(Date.now() - 30_000).toISOString();
    expect(formatRelativeTs(ts)).toBe("hace 1 min");
  });

  it("devuelve horas para timestamps de horas atrás", () => {
    const ts = new Date(Date.now() - 3 * 3600_000).toISOString();
    expect(formatRelativeTs(ts)).toContain("3 h");
  });

  it("devuelve días para timestamps de días atrás", () => {
    const ts = new Date(Date.now() - 2 * 86_400_000).toISOString();
    expect(formatRelativeTs(ts)).toContain("2 d");
  });
});

describe("normalizeText", () => {
  it("elimina tildes y convierte a minúsculas", () => {
    expect(normalizeText("Ángel")).toBe("angel");
    expect(normalizeText("HÉROE")).toBe("heroe");
    expect(normalizeText("café")).toBe("cafe");
  });

  it("maneja nulo y vacío sin error", () => {
    expect(normalizeText(null)).toBe("");
    expect(normalizeText(undefined)).toBe("");
    expect(normalizeText("")).toBe("");
  });
});

describe("stageLabel", () => {
  it("convierte snake_case a Title Case", () => {
    expect(stageLabel("intencion_ofertas")).toBe("Intencion Ofertas");
    expect(stageLabel("inicio")).toBe("Inicio");
  });

  it("devuelve 'Sin Etapa' para valor nulo", () => {
    expect(stageLabel(null)).toBe("Sin Etapa");
  });
});

describe("compactActorId", () => {
  const base: MetaInboxThread = {
    sessionId: "s1", actorExternalId: "56912345678@s.whatsapp.net",
    objectType: "WHATSAPP", sourceChannel: null, threadStatus: "OPEN",
    attentionMode: "HUMAN", threadStage: "inicio", displayName: "Test",
    firstName: null, lastName: null, phone: null, rut: null,
    address: null, email: null, notes: null, city: null, region: null, comuna: null,
    lastMessageText: null, lastDirection: "INCOMING", lastMessageAt: new Date().toISOString(),
  };

  it("prefiere el campo phone cuando existe", () => {
    expect(compactActorId({ ...base, phone: "+56912345678" })).toBe("+56912345678");
  });

  it("extrae número de teléfono de JID de WhatsApp", () => {
    expect(compactActorId(base)).toBe("56912345678");
  });

  it("trunca actorExternalId largo", () => {
    const long = { ...base, actorExternalId: "a".repeat(30), phone: null };
    const result = compactActorId(long);
    expect(result).toContain("...");
    expect(result.length).toBeLessThan(30);
  });
});

describe("queue alerts", () => {
  const base: MetaInboxThread = {
    sessionId: "s1", actorExternalId: "56912345678@s.whatsapp.net",
    objectType: "WHATSAPP", sourceChannel: null, threadStatus: "OPEN",
    attentionMode: "HUMAN", threadStage: "inicio", displayName: "Test",
    firstName: null, lastName: null, phone: null, rut: null,
    address: null, email: null, notes: null, city: null, region: null, comuna: null,
    lastMessageText: null, lastDirection: "INCOMING", lastMessageAt: new Date().toISOString(),
    assignedUserId: null,
    queueEnteredAt: null,
  };

  it("calcula edad de cola para thread humano sin asignar", () => {
    const now = Date.parse("2026-06-09T12:30:00.000Z");
    const thread = { ...base, queueEnteredAt: "2026-06-09T12:00:00.000Z" };
    expect(getQueueAgeMs(thread, now)).toBe(30 * 60_000);
    expect(formatQueueAge(getQueueAgeMs(thread, now))).toBe("30m");
  });

  it("clasifica warning y critical por tiempo en cola", () => {
    const now = Date.parse("2026-06-09T12:30:00.000Z");
    expect(
      getQueueAlertLevel({ ...base, queueEnteredAt: "2026-06-09T12:19:00.000Z" }, now),
    ).toBe("warning");
    expect(
      getQueueAlertLevel({ ...base, queueEnteredAt: "2026-06-09T11:59:00.000Z" }, now),
    ).toBe("critical");
  });

  it("resume cola humana separando warning y critical", () => {
    const now = Date.parse("2026-06-09T12:30:00.000Z");
    const summary = summarizeQueueAlerts(
      [
        { ...base, sessionId: "a", queueEnteredAt: "2026-06-09T12:25:00.000Z" },
        { ...base, sessionId: "b", queueEnteredAt: "2026-06-09T12:19:00.000Z" },
        { ...base, sessionId: "c", queueEnteredAt: "2026-06-09T11:50:00.000Z" },
        { ...base, sessionId: "d", assignedUserId: 8, queueEnteredAt: "2026-06-09T11:50:00.000Z" },
      ],
      now,
    );
    expect(summary).toEqual({ total: 3, warning: 1, critical: 1 });
  });
});
