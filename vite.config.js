import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "local-dashboard-api",
      apply: "serve",
      configureServer(server) {
        let local;
        server.middlewares.use((req, res, next) => {
          if (!req.url?.startsWith("/api/dashboard")) return next();
          local ??= import("./scripts/dashboard-dev.js").then((m) =>
            m.localDashboard(),
          );
          local.then((l) => l.middleware(req, res, next)).catch(next);
        });
      },
    },
  ],
  build: {
    rollupOptions: {
      input: { portfolio: "index.html", dashboard: "dashboard/index.html" },
    },
  },
});
