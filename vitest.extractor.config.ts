import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Keep handler tests outside the app's RPC compilation; all network/database I/O is mocked.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/extractor-*.test.ts", "tests/subjects-response-shape.test.ts", "tests/design-stage6-smoke.test.ts", "tests/published-catalog-contract.test.ts", "tests/landing-contract.test.ts", "tests/auth-stage8.test.ts"] },
});