import { defineConfig } from "vite";
import path from "node:path";

export default defineConfig({
  root: path.resolve(__dirname, "src/templates/math-race-3d"),
  base: "./",
  build: {
    outDir: path.resolve(__dirname, "dist-scene"),
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, "src/templates/math-race-3d/scene.html"),
    },
  },
});
