import { cpSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/AI-Ghost/",
  root: ".",
  // Direct Pages deployments serve models/ as-is. Keep that path in dist too.
  plugins: [{
    name: "copy-bob-models",
    apply: "build",
    writeBundle({ dir }) {
      cpSync(resolve("models"), resolve(dir, "models"), { recursive: true });
      cpSync(resolve("stories"), resolve(dir, "stories"), { recursive: true });
    },
  }],
  publicDir: "public",
  build: {
    outDir: "dist",
    sourcemap: false,
  },
  server: {
    open: true,
  },
});
