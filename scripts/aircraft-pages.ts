import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import {
  aircraftPageDescription, aircraftPageName, aircraftPagePath, aircraftPageTypes,
  aircraftTypeForPath, escapeHtml, renderAircraftDetails,
} from "../web/aircraftDetails.ts";
import { AIRCRAFT_PAGE_COPY } from "../web/aircraftPageCopy.ts";

export const siteOrigin = "https://aircraft-designer.app";

function replaceSection(html: string, name: string, content: string): string {
  const start = `<!-- ${name}:start -->`;
  const end = `<!-- ${name}:end -->`;
  const first = html.indexOf(start);
  const last = html.indexOf(end, first + start.length);
  if (first < 0 || last < 0) throw new Error(`Missing template markers for ${name}`);
  return html.slice(0, first + start.length) + "\n" + content + "\n" + html.slice(last);
}

export function renderAircraftEditor(html: string, type?: string): string {
  const icao = type ?? "A320";
  const panel = `<details class="aircraft-passport aircraft-info" id="aircraft-details" data-aircraft-type="${icao}">
      ${renderAircraftDetails(icao)}
    </details>`;
  const page = replaceSection(html, "aircraft-info", panel);
  if (!type) return page;
  const name = aircraftPageName(type);
  const title = `${name} — ${AIRCRAFT_PAGE_COPY[type]?.topic ?? "3D-модель и компоновки"} | Aircraft Designer`;
  const description = aircraftPageDescription(type);
  const canonical = siteOrigin + aircraftPagePath(type);
  return replaceSection(page, "aircraft-metadata", `<title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <link rel="canonical" href="${canonical}">
    <meta property="og:type" content="website">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${canonical}">
    <script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: `Aircraft Designer — ${name}`,
      applicationCategory: "DesignApplication",
      operatingSystem: "Web",
      url: canonical,
      description,
    }).replaceAll("<", "\\u003c")}</script>`)
    .replace("<h1>Aircraft Designer</h1>", `<h1>${escapeHtml(name)}</h1>`);
}

export function aircraftEditorPages(): Plugin {
  return {
    name: "aircraft-editor-pages",
    enforce: "post",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (!aircraftTypeForPath(url.pathname)) return next();
        try {
          const template = await readFile(resolve(server.config.root, "index.html"), "utf8");
          const html = await server.transformIndexHtml(url.pathname + url.search, template);
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(html);
        } catch (error) {
          next(error);
        }
      });
    },
    transformIndexHtml(html, context) {
      return renderAircraftEditor(html, aircraftTypeForPath(context.path.split("?")[0]));
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const entry = bundle["index.html"];
        if (entry?.type !== "asset" || typeof entry.source !== "string") this.error("Missing built editor HTML");
        for (const type of aircraftPageTypes) {
          this.emitFile({
            type: "asset",
            fileName: aircraftPagePath(type).slice(1) + "index.html",
            source: renderAircraftEditor(entry.source, type),
          });
        }
      },
    },
  };
}
