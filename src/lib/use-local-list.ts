"use client";

import { useState } from "react";
import { useApp } from "./store";

// Mount after AppShell hydration. An empty saved list is an intentional state.
export function useLocalList<T>(key: string, initial: T[], valid: (item: T) => boolean) {
  const toast = useApp((s) => s.toast);
  const [items, setItems] = useState<T[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (Array.isArray(saved) && saved.every(valid)) return saved;
    } catch {
      // Storage may be unavailable in private browsing.
    }
    return initial;
  });
  function save(next: T[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      toast("Changes are temporary", "Device storage is unavailable or full.", "error");
    }
    setItems(next);
  }
  return [items, save] as const;
}
