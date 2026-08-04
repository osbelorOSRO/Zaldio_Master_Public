// Toast propio (reemplaza sonner) — sin inyección de <style> en runtime.
// Todo el estilo vive en globals.css (clases .toast-*, tokens --toast-*), que se
// compila a CSS servido desde 'self'. Esto permite que style-src NO lleve
// 'unsafe-inline' y que la política CSP estricta aguante sin violaciones.
//
// API pública compatible con el wrapper existente:
//   toast.success(mensaje)  ·  toast.error(mensaje)
//   <Toaster />  (montar una vez en la raíz)

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, XCircle, X } from "lucide-react";

export type ToastType = "success" | "error";
export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

const DURATION_MS = 4000;
const EXIT_MS = 200; // debe coincidir con la transición en globals.css

// ── Store externo (permite llamar toast.success/error fuera de React) ──────────
let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const getSnapshot = () => items;

function remove(id: number) {
  items = items.filter((i) => i.id !== id);
  emit();
}

function add(type: ToastType, message: string): number {
  const id = nextId++;
  items = [{ id, type, message }, ...items];
  emit();
  return id;
}

export const toast = {
  success: (message: string) => add("success", message),
  error: (message: string) => add("error", message),
};

// ── UI ─────────────────────────────────────────────────────────────────────────
function ToastCard({ item }: { item: ToastItem }) {
  const [open, setOpen] = useState(false);

  const close = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => remove(item.id), EXIT_MS);
  }, [item.id]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setOpen(true));
    const timer = window.setTimeout(close, DURATION_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [close]);

  const Icon = item.type === "success" ? CheckCircle2 : XCircle;

  return (
    <div
      className="toast-card pointer-events-auto flex items-start gap-3 rounded-lg px-4 py-3 shadow-lg"
      data-type={item.type}
      data-state={open ? "open" : "closed"}
      role={item.type === "error" ? "alert" : "status"}
      aria-live={item.type === "error" ? "assertive" : "polite"}
    >
      <Icon className="toast-icon mt-0.5 h-5 w-5 shrink-0" data-type={item.type} aria-hidden="true" />
      <p className="flex-1 text-sm leading-relaxed break-words">{item.message}</p>
      <button
        type="button"
        onClick={close}
        className="shrink-0 rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
        aria-label="Cerrar notificación"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function Toaster() {
  const list = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="toast-viewport pointer-events-none fixed bottom-4 right-4 z-[9999] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2">
      {list.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </div>,
    document.body,
  );
}
