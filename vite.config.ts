import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function webcontainerHeadersPlugin(): Plugin {
  const applyHeaders = (
    req: { url?: string },
    res: { setHeader: (k: string, v: string) => void },
    next: () => void
  ) => {
    if (req.url?.startsWith("/webcontainer/connect/")) {
      res.setHeader("Cross-Origin-Embedder-Policy", "unsafe-none");
      res.setHeader("Cross-Origin-Opener-Policy", "unsafe-none");
    } else {
      res.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    }
    next();
  };

  return {
    name: "code0-webcontainer-headers",
    configureServer(server) {
      server.middlewares.use(applyHeaders);
    },
    configurePreviewServer(server) {
      server.middlewares.use(applyHeaders);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), webcontainerHeadersPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: 4173,
  },
  optimizeDeps: {
    exclude: ["@webcontainer/api"],
  },
});
