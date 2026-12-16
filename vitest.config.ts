import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 30000,
    hookTimeout: 30000,
    environment: "node",
    include: ["src/__tests__/**/*.test.ts"],
    coverage: {
      thresholds: { statements: 73, branches: 66, functions: 63, lines: 75 },
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: ["src/**/*.ts"],
      exclude: ["src/stdio.ts", "src/http-server.ts", "src/cli.ts"],
    },
  },
});
