import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: {
    // The 3D scene (three + r3f + drei) is a lazily loaded chunk of ~1MB; the entry stays small.
    chunkSizeWarningLimit: 1100,
  },
});
