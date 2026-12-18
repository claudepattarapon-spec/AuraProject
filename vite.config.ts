import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "VITE_");
  return {
  // GitHub Pages ใช้ base=/AuraProject/ (ตั้งผ่าน VITE_BASE ตอน build)
  base: env.VITE_BASE ?? "/",
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
  },
};
});
