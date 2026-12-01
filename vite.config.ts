import { execFileSync } from "node:child_process";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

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
// npm run build — один офлайн-файл dist/index.html: three.js, ядро, шрифт и стили внутри.
export default defineConfig({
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
  plugins: [viteSingleFile()],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
  },
});
