import { defineConfig } from "vitest/config";

// Route Handlers against the dedicated *_test PostgreSQL database (Module 9).
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/api-db/**/*.test.ts"],
    setupFiles: ["tests/api-db/setup.ts"],
    fileParallelism: false, // one test database, used by one file at a time
    unstubGlobals: true,
    clearMocks: true,
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
