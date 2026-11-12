/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  // te same zmienne co aplikacja (frontend/.env, .env.local) – adres API jest zdefiniowany tylko tam
  const env = loadEnv(mode, import.meta.dirname, "");
  const apiBase = env.VITE_API_BASE_URL;
  const proxyTarget = env.API_PROXY_TARGET || "http://127.0.0.1:5055";

  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
    server: {
      port: 5173,
      // npm run dev: względny adres API (np. "/api") przekazujemy do serwera Flask;
      // przy adresie absolutnym przeglądarka łączy się z nim bezpośrednio i proxy nie jest potrzebne
      proxy: apiBase?.startsWith("/") ? { [apiBase]: { target: proxyTarget, changeOrigin: true } } : undefined,
    },
    // aplikacja lokalna (serwowana z dysku) – jeden bundle ~530 kB jest OK
    build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 800 },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      restoreMocks: true,
      // testy widoków renderują do 300 ofert z routerem; przy równoległym uruchamianiu 5 s (domyślne) bywa za mało
      testTimeout: 15_000,
      unstubEnvs: true,
      coverage: {
        provider: "v8",
        include: ["src/**/*.{ts,tsx}"],
        exclude: ["src/shared/components/ui/**", "src/test/**", "src/main.tsx", "src/**/*.test.{ts,tsx}", "src/**/index.ts", "src/vite-env.d.ts"],
        reporter: ["text", "html", "lcov"],
      },
    },
  };
});
