import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import solidPlugin from "vite-plugin-solid";

const host = process.env.TAURI_DEV_HOST;

function removeCrossorigin() {
  return {
    name: "remove-crossorigin",
    transformIndexHtml(html: string) {
      return html.replace(/\s*crossorigin/g, "");
    },
  };
}

export default defineConfig({
  plugins: [solidPlugin(), tailwindcss(), removeCrossorigin()],
  clearScreen: false,
  server: {
    host: host || "127.0.0.1",
    port: 1420,
    strictPort: true,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: {
    target: "es2021",
    minify: !process.env.TAURI_DEBUG ? "esbuild" : false,
    sourcemap: !!process.env.TAURI_DEBUG,
    /** Plotly is ~4.5MB minified; warn threshold is in kB (default 500). */
    chunkSizeWarningLimit: 6000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/plotly.js-dist-min")) {
            return "plotly";
          }
        },
      },
    },
  },
});
