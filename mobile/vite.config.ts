import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  envDir: "..",
  optimizeDeps: {
    include: [
      "three/examples/jsm/loaders/PCDLoader.js",
      "three/examples/jsm/loaders/PLYLoader.js",
      "three/examples/jsm/controls/OrbitControls.js",
    ],
  },
});
