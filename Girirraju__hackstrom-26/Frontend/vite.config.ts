import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendOrigin = env.VITE_BACKEND_ORIGIN || "http://127.0.0.1:8000";

  return {
    server: {
      host: "::",
      port: 8080,
      strictPort: false,
      proxy: {
        "/api": {
          target: backendOrigin,
          changeOrigin: true,
          secure: false,
        },
        "/ws": {
          target: backendOrigin,
          changeOrigin: true,
          secure: false,
          ws: true,
        },
      },
    },
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    optimizeDeps: {
      include: ["three", "@react-three/fiber"],
      exclude: ["@openmeteo/weather-map-layer", "@openmeteo/file-reader", "@openmeteo/file-format-wasm"],
      force: true,
    },
    build: {
      commonjsOptions: {
        include: [/three/, /@react-three\/fiber/],
      },
    },
  };
});
// Force Vite server restart
