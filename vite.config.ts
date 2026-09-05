import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { strictPort: true },
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        privacy: fileURLToPath(new URL("./privacy.html", import.meta.url)),
      },
      output: {
        manualChunks(id) {
          if (id.includes("/data/catalogue.json")) return "catalogue";
          if (id.includes("/data/availability.json")) return "availability";
          if (id.includes("node_modules")) return "vendor";
        },
      },
    },
  },
});
