/// <reference types="vitest/config" />
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Build output goes into the FastAPI app source dir so one Databricks App serves SPA + API
// (POC 1 research R7). `static/` is git-ignored and synced via databricks.yml `sync.include`.
export default defineConfig({
  // The router plugin must come before the React plugin (POC 12 research R3).
  plugins: [
    // Code splitting is off under Vitest (lazy route chunks slow/flaky in jsdom); on for builds.
    tanstackRouter({ target: "react", autoCodeSplitting: !process.env.VITEST, routesDirectory: "src/routes" }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  build: {
    outDir: "../backend/static",
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
  server: {
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/setupTests.ts"],
    globals: true,
    exclude: ["e2e/**", "node_modules/**"],
  },
});
