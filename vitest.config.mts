import { defineConfig } from "vitest/config";

// Practicum module 12: one configuration, two projects.
// - unit: no database, no .env file. `npm test` and CI run only this project.
// - integrasi: real Prisma queries on the *_test database (tests/api-db/setup.ts).
export default defineConfig({
  resolve: { tsconfigPaths: true }, // the "@/" alias, built into Vite 8
  test: {
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts", "app/**/actions.ts", "app/api/**/route.ts"],
      reporter: ["text", "html", "json-summary"],
      thresholds: { lines: 70, branches: 60 },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/**/*.test.ts"],
          exclude: ["tests/api-db/**", "node_modules/**"],
        },
      },
      {
        extends: true,
        test: {
          name: "integrasi",
          include: ["tests/api-db/**/*.test.ts"],
          setupFiles: ["tests/api-db/setup.ts"],
          fileParallelism: false, // one test database, used by one file at a time
          unstubGlobals: true,
          clearMocks: true,
          testTimeout: 20000,
          hookTimeout: 30000,
        },
      },
    ],
  },
});
