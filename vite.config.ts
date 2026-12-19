import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const isolationHeaders = {
  "Cross-Origin-Embedder-Policy": "credentialless",
  "Cross-Origin-Opener-Policy": "same-origin",
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    headers: isolationHeaders,
    port: 5173,
    strictPort: false,
  },
  preview: {
    headers: isolationHeaders,
    port: 4173,
  },
  optimizeDeps: {
    exclude: ["@webcontainer/api"],
  },
});
