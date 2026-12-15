/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  // the same variables as the app (frontend/.env, .env.local) – the API address is defined only there
  const env = loadEnv(mode, import.meta.dirname, "");
  const apiBase = env.VITE_API_BASE_URL;
  const proxyTarget = env.API_PROXY_TARGET || "http://127.0.0.1:5055";

  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
    server: {
      port: 5173,
      // npm run dev: a relative API address (e.g. "/api") is proxied to the Flask server;
      // with an absolute address the browser connects directly and no proxy is needed
      proxy: apiBase?.startsWith("/") ? { [apiBase]: { target: proxyTarget, changeOrigin: true } } : undefined,
    },
    // local app (served from disk) – a single ~530 kB bundle is fine
    build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 800 },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      restoreMocks: true,
      // view tests render up to 300 offers with a router; the default 5 s is sometimes too little when run in parallel
      testTimeout: 15_000,
      unstubEnvs: true,
      coverage: {
        provider: "v8",
        include: ["src/**/*.{ts,tsx}"],
        exclude: ["src/shared/components/ui/**", "src/test/**", "src/main.tsx", "src/**/*.test.{ts,tsx}", "src/**/index.ts", "src/vite-env.d.ts"],
        reporter: ["text", "html", "lcov"],
        // the minimum for the whole app – `npm run test:coverage` (and CI) fails below it
        thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
      },
    },
  };
});
