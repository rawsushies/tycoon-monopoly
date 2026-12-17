import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Relative asset URLs so the build also runs from a sub-path (artifact hosting, previews).
  base: "./",
  plugins: [react()],
  server: { port: 5173 },
  build: {
    // The 3D scene (three + r3f + drei) is a lazily loaded chunk of ~1MB; the entry stays small.
    chunkSizeWarningLimit: 1100,
  },
});
