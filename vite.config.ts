import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Statická stránka pre GitHub Pages: relatívne cesty (base "./"), výstup do docs/.
export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "next/link": path.resolve(__dirname, "src/shim/next-link.tsx"),
      "next/navigation": path.resolve(__dirname, "src/shim/next-navigation.ts"),
    },
  },
  build: { outDir: "docs", emptyOutDir: true, assetsInlineLimit: 0 },
});
