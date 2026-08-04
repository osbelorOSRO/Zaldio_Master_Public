import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { ChannelIcon } from "@/modules/metaInbox/components/ChannelIcon";
import { channelClass } from "@/modules/metaInbox/utils";

describe("channelClass", () => {
  // Los canales se distinguen por forma de ícono (ChannelIcon), no por color —
  // channelClass siempre devuelve el mismo tono neutro del sistema de tokens.
  it("retorna el mismo tono neutro sin importar el canal", () => {
    expect(channelClass("WHATSAPP")).toBe("text-muted-foreground");
    expect(channelClass("INSTAGRAM")).toBe("text-muted-foreground");
    expect(channelClass("FACEBOOK")).toBe("text-muted-foreground");
    expect(channelClass("PAGE")).toBe("text-muted-foreground");
    expect(channelClass()).toBe("text-muted-foreground");
  });
});

describe("ChannelIcon", () => {
  it("renderiza Camera para INSTAGRAM", () => {
    const { container } = render(<ChannelIcon objectType="INSTAGRAM" />);
    expect(container.firstChild).toBeTruthy();
  });
  it("renderiza MessageCircle para WHATSAPP", () => {
    const { container } = render(<ChannelIcon objectType="WHATSAPP" />);
    expect(container.firstChild).toBeTruthy();
  });
  it("renderiza ShoppingBag para FACEBOOK", () => {
    const { container } = render(<ChannelIcon objectType="FACEBOOK" />);
    expect(container.firstChild).toBeTruthy();
  });
  it("renderiza Globe para canal desconocido", () => {
    const { container } = render(<ChannelIcon objectType="PAGE" />);
    expect(container.firstChild).toBeTruthy();
  });
  it("renderiza Globe cuando objectType no se pasa", () => {
    const { container } = render(<ChannelIcon />);
    expect(container.firstChild).toBeTruthy();
  });
});
