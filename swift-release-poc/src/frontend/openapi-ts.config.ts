import { defineConfig } from "@hey-api/openapi-ts";

// Generated client is committed (POC 12 research R5). Regenerate with `npm run gen:api`.
export default defineConfig({
  input: "openapi.json",
  output: { path: "src/client" },
  plugins: [
    "@hey-api/client-axios",
    "@hey-api/typescript",
    "@hey-api/sdk",
    "@tanstack/react-query",
  ],
});
