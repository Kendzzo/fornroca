import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src"), "npm:pdf-lib@1.17.1": "pdf-lib", "npm:pngjs@7.0.0": "pngjs", "npm:jpeg-js@0.4.4": "jpeg-js" },
  },
});
