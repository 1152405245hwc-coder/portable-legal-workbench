import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  build: {
    outDir: "dist-web",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-motion": ["motion"],
          "vendor-ui": ["@radix-ui/react-dialog", "lucide-react", "sonner"],
          "vendor-schema": ["yaml", "zod"],
        },
      },
    },
  },
});
