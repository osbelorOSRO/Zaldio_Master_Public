import { useEffect, useState } from "react";
import { DEFAULT_VISIBLE, STORAGE_KEY, type ColKey } from "../constants";

const loadColVisibility = (): Record<ColKey, boolean> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VISIBLE;
    return { ...DEFAULT_VISIBLE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_VISIBLE;
  }
};

/** Visibilidad de columnas de la tabla, persistida en localStorage. */
export function useColumnVisibility() {
  const [colVisible, setColVisible] = useState<Record<ColKey, boolean>>(loadColVisibility);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(colVisible));
  }, [colVisible]);

  const toggleCol = (key: ColKey) => {
    setColVisible((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetCols = () => setColVisible(DEFAULT_VISIBLE);

  return { colVisible, toggleCol, resetCols };
}
