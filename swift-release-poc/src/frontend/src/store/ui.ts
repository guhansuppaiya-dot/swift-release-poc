import { useEffect, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

/** data-model.md UiPreferences (browser only, never sent to the server). */
export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const UI_STORAGE_KEY = "swift-ui";

type UiState = {
  theme: Theme;
  sidebarCollapsed: boolean;
  setTheme: (theme: Theme) => void;
  toggleSidebar: () => void;
};

const memory = new Map<string, string>();

/** localStorage when allowed; in-memory fallback when storage is blocked (spec edge case). */
export const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return memory.get(name) ?? null;
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      memory.set(name, value);
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      memory.delete(name);
    }
  },
};

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: "system",
      sidebarCollapsed: false,
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    {
      name: UI_STORAGE_KEY,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ theme: s.theme, sidebarCollapsed: s.sidebarCollapsed }),
    },
  ),
);

const DARK_QUERY = "(prefers-color-scheme: dark)";

function mediaQuery(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(DARK_QUERY)
    : null;
}

function subscribeSystem(onChange: () => void): () => void {
  const mq = mediaQuery();
  if (!mq) return () => {};
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function useSystemPrefersDark(): boolean {
  return useSyncExternalStore(
    subscribeSystem,
    () => mediaQuery()?.matches ?? false,
    () => false,
  );
}

/** Derived theme: the stored choice, or the system preference when the choice is `system`. */
export function useResolvedTheme(): ResolvedTheme {
  const theme = useUiStore((s) => s.theme);
  const systemDark = useSystemPrefersDark();
  if (theme === "system") return systemDark ? "dark" : "light";
  return theme;
}

/** Keeps `<html class="dark">` in step with the resolved theme. */
export function useApplyTheme(): ResolvedTheme {
  const resolved = useResolvedTheme();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.style.colorScheme = resolved;
  }, [resolved]);
  return resolved;
}
