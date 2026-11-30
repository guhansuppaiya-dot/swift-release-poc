import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { requests } from "@/test/handlers";
import { server } from "@/test/server";

// --- jsdom gaps used by Radix, AG Grid and ECharts -----------------------------------------
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
window.scrollTo = (() => {}) as typeof window.scrollTo;
// ECharts measures text with a 2D context even with the SVG renderer.
HTMLCanvasElement.prototype.getContext = (() => ({
  measureText: (t: string) => ({ width: t.length * 6 }),
  font: "",
})) as unknown as typeof HTMLCanvasElement.prototype.getContext;

/** Controllable `prefers-color-scheme: dark` for theme tests. */
export const media = { dark: false, listeners: new Set<() => void>() };
export function setSystemDark(dark: boolean) {
  media.dark = dark;
  media.listeners.forEach((l) => l());
}
window.matchMedia = ((query: string) => ({
  get matches() {
    return query.includes("dark") ? media.dark : false;
  },
  media: query,
  onchange: null,
  addEventListener: (_: string, l: () => void) => media.listeners.add(l),
  removeEventListener: (_: string, l: () => void) => media.listeners.delete(l),
  addListener: (l: () => void) => media.listeners.add(l),
  removeListener: (l: () => void) => media.listeners.delete(l),
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

// --- simulated back end --------------------------------------------------------------------
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(async () => {
  cleanup();
  server.resetHandlers();
  requests.length = 0;
  media.dark = false;
  window.localStorage.clear();
  const { useUiStore } = await import("@/store/ui");
  useUiStore.setState({ theme: "system", sidebarCollapsed: false });
  document.documentElement.className = "";
});
afterAll(() => server.close());
