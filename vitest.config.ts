import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 180_000,
    hookTimeout: 60_000,
    // Never let a developer's real Supabase project leak into tests.
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
    },
    // The generator suite runs hundreds of puzzles against the 5k-word bank.
    // Running it alongside the other files starves the worker RPC channel
    // (60s vitest timeout), so files run one at a time.
    fileParallelism: false,
  },
});
