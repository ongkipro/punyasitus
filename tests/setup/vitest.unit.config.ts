import { defineConfig } from "vitest/config";

const maxWorkers = Number(process.env.VITEST_MAX_WORKERS ?? 2);

export default defineConfig({
  test: {
    include: ["tests/**/unit.test.ts", "tests/**/*.unit.test.ts"],
    environment: "node",
    maxWorkers,
    // Several unit suites run real SQLite drills and CLI subprocesses that exceed
    // Vitest's 5 s default on slower hosts; hosted runners passed only by speed.
    testTimeout: 60_000,
  },
});
