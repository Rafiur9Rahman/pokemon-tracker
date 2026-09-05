import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { strictPort: true },
  build: {
    target: "es2022",
    rollupOptions: {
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
