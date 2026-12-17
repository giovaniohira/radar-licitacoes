import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "node", include: ["tests/**/*.test.ts"], fileParallelism: false, env: { SESSION_SECRET: process.env.SESSION_SECRET ?? "test-session-secret-0123456789abcdef" } },
});
