import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/web/src/**/*.test.{ts,tsx}"],
    coverage: { include: ["packages/*/src/**"], exclude: ["**/*.test.ts"] },
  },
});
