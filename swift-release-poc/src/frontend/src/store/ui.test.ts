import { act, renderHook } from "@testing-library/react";
import { setSystemDark } from "@/setupTests";
import { safeStorage, UI_STORAGE_KEY, useApplyTheme, useResolvedTheme, useUiStore } from "@/store/ui";

describe("UI preference store (data-model.md UiPreferences)", () => {
  it("defaults to system theme and an expanded sidebar", () => {
    const s = useUiStore.getState();
    expect(s.theme).toBe("system");
    expect(s.sidebarCollapsed).toBe(false);
  });

  it("persists theme and sidebar under the swift-ui key", () => {
    act(() => {
      useUiStore.getState().setTheme("dark");
      useUiStore.getState().toggleSidebar();
    });
    const stored = JSON.parse(window.localStorage.getItem(UI_STORAGE_KEY)!);
    expect(stored.state).toEqual({ theme: "dark", sidebarCollapsed: true });
  });

  it("falls back to memory when localStorage throws", () => {
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const remove = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      expect(() => act(() => useUiStore.getState().setTheme("light"))).not.toThrow();
      expect(useUiStore.getState().theme).toBe("light");
      safeStorage.setItem("x", "1");
      expect(safeStorage.getItem("x")).toBe("1");
      safeStorage.removeItem("x");
      expect(safeStorage.getItem("x")).toBeNull();
    } finally {
      set.mockRestore();
      remove.mockRestore();
      get.mockRestore();
    }
  });

  it("resolves the system theme and follows its change event", () => {
    const { result } = renderHook(() => useResolvedTheme());
    expect(result.current).toBe("light");
    act(() => setSystemDark(true));
    expect(result.current).toBe("dark");
    act(() => useUiStore.getState().setTheme("light"));
    expect(result.current).toBe("light");
  });

  it("applies html.dark for the resolved theme", () => {
    renderHook(() => useApplyTheme());
    expect(document.documentElement).not.toHaveClass("dark");
    act(() => useUiStore.getState().setTheme("dark"));
    expect(document.documentElement).toHaveClass("dark");
  });
});
