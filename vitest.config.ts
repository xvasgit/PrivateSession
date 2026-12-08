import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Database-backed API tests need .env.test; run them with `npm run test:db`.
    exclude: ["tests/api-db/**", "node_modules/**"],
  },
});
