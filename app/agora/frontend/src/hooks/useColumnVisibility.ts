import { useEffect, useRef, useState } from "react";

export type ColDef<K extends string> = {
  key: K;
  label: string;
  locked?: boolean;
};

export function useColumnVisibility<K extends string>(
  storageKey: string,
  defaults: Record<K, boolean>,
) {
  const [colVisible, setColVisible] = useState<Record<K, boolean>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  });

  const [showPicker, setShowPicker] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(colVisible));
    } catch {
      // localStorage no disponible (privado/incognito, cuota excedida, etc.) — no bloquear la UI.
    }
  }, [colVisible, storageKey]);

  useEffect(() => {
    if (!showPicker) return;
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowPicker(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showPicker]);

  const vis = (key: K) => colVisible[key] ?? defaults[key];
  const toggleCol = (key: K) => setColVisible((prev) => ({ ...prev, [key]: !prev[key] }));
  const resetCols = () => setColVisible(defaults);

  return { colVisible, vis, toggleCol, resetCols, showPicker, setShowPicker, pickerRef };
}
