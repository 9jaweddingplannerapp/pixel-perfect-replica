// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";
import type { Plugin } from "vite";

// The app must only ever ship a bundle that talks to the current Supabase project.
// A stale deploy environment (or a leftover .env value) used to bake a dead project
// URL into the client bundle, so refuse to build unless the project ref matches.
const REQUIRED_SUPABASE_PROJECT_REF = "cgrobpzgtoztiwgjcacy";
const REQUIRED_SUPABASE_HOST = `${REQUIRED_SUPABASE_PROJECT_REF}.supabase.co`;

function requireSupabaseProject(): Plugin {
  return {
    name: "require-supabase-project",
    apply: "build",
    config(_config, { mode }) {
      // Read the same env Vite injects into the bundle: process.env wins over .env files.
      const env = loadEnv(mode, process.cwd(), "VITE_");
      const url = env.VITE_SUPABASE_URL?.trim() ?? "";

      let host = "";
      try {
        host = new URL(url).hostname.toLowerCase();
      } catch {
        host = "";
      }

      if (host !== REQUIRED_SUPABASE_HOST) {
        throw new Error(
          [
            "[require-supabase-project] Refusing to build: VITE_SUPABASE_URL does not point at the current Supabase project.",
            `  expected: https://${REQUIRED_SUPABASE_HOST}`,
            `  received: ${url || "(unset)"}`,
            `  mode:     ${mode}`,
            "",
            "Fix the build environment (or .env) so VITE_SUPABASE_URL is the project URL above,",
            "then rebuild. Shipping a bundle against a different project breaks auth and data access.",
          ].join("\n"),
        );
      }
    },
  };
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    plugins: [requireSupabaseProject()],
  },
});
