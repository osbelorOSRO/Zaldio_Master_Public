import { toast } from "@/components/toast";

export function notificarExito(mensaje: string) {
  toast.success(mensaje);
}

export function notificarError(mensaje: string) {
  toast.error(mensaje);
}

export function mensajeError(e: unknown, fallback: string): string {
  if (e && typeof e === "object") {
    const resp = (e as Record<string, unknown>).response;
    if (resp && typeof resp === "object") {
      const data = (resp as Record<string, unknown>).data;
      if (data && typeof data === "object") {
        const msg = (data as Record<string, unknown>).message;
        if (typeof msg === "string" && msg) return msg;
      }
    }
    if (e instanceof Error && e.message) return e.message;
  }
  return fallback;
}
