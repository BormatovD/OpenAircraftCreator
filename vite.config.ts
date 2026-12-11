import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { aircraftEditorPages } from "./scripts/aircraft-pages.ts";

function modelRevision(): string {
  try {
    const git = (args: string[]) => execFileSync("git", args, {
      cwd: import.meta.dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const revision = git(["rev-parse", "HEAD"]);
    return git(["status", "--porcelain"]) ? `${revision}-local` : revision;
  } catch {
    return "local";
  }
}

// npm run dev   — живая разработка (web/), ядро импортируется из src/ напрямую.
// npm run build сохраняет автономный dist/index.html. Сборка для сайта загружает
// общий редактор с разных страниц, а обработчик документов — при первом экспорте.
export default defineConfig(({ mode }) => ({
  root: "web",
  define: { __OAC_MODEL_REVISION__: JSON.stringify(modelRevision()) },
  server: {
    proxy: {
      "^/api/aircraft/type(?:\\?|$)": {
        target: "https://flightcost.app",
        changeOrigin: true,
        configure(proxy) {
          proxy.on("proxyReq", req => {
            req.removeHeader("cookie");
            req.removeHeader("authorization");
          });
          proxy.on("proxyRes", res => { delete res.headers["set-cookie"]; });
        },
      },
    },
  },
  resolve: {
    alias: mode === "site" ? [] : [{
      find: "./worker.ts?worker",
      replacement: fileURLToPath(new URL("./web/reports/worker.ts", import.meta.url)) + "?worker&inline",
    }],
  },
  worker: {
    rolldownOptions: {
      // jsPDF uses these only for HTML and SVG import. Reports draw text and tables.
      external: ["html2canvas", "dompurify", "canvg"],
      output: { codeSplitting: false },
    },
  },
  plugins: [...(mode === "site" ? [] : [viteSingleFile()]), aircraftEditorPages()],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
  },
}));
