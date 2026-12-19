import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  server: { host: "0.0.0.0" },
  build: {
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), "index.html"),
        farmPreview: resolve(process.cwd(), "farm-cultivation-design-preview.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/three/")) return "three-vendor";
          if (id.includes("/node_modules/@react-three/")) return "react-three-vendor";
          if (id.includes("/node_modules/zustand/")) return "state-vendor";
        },
      },
    },
  },
});
