import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Isolated test database + deterministic auth config.
    env: {
      DB_FILE: "./data/test.db",
      JWT_SECRET: "test-secret-0123456789abcdef",
      LOG_LEVEL: "fatal",
      PUBLIC_URL: "http://localhost:3123",
      SKIP_CONSENT: "true", // tests need the scriptable auto-redirect, not the consent UI
    },
    setupFiles: ["./test/setup.ts"],
    fileParallelism: false,
  },
});
