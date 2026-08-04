import { useState } from "react";

/** Copiar un valor al portapapeles con feedback visual temporal (1.2s) por key. */
export function useClipboardFeedback(setError: (message: string | null) => void) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = async (key: string, value?: string | null) => {
    const text = String(value || "").trim();
    if (!text || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1200);
    } catch {
      setError("No se pudo copiar el valor");
    }
  };

  return { copiedKey, copyToClipboard };
}
