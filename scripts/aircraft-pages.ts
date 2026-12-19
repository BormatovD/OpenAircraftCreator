import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import {
  aircraftPageDescription, aircraftPageName, aircraftPagePath, aircraftPageTypes,
  aircraftTypeForPath, escapeHtml, renderAircraftDetails,
} from "../web/aircraftDetails.ts";
import { AIRCRAFT_PAGE_COPY } from "../web/aircraftPageCopy.ts";

import { tourPages, tourPageAt } from "../web/tourPages.ts";
import { engineLessons, partLessons } from "../web/partLessons.ts";
import { A320CEO } from "../src/aircraft/a320.ts";
import { cabinRowsFor } from "../src/integration/flightcost.ts";

export const siteOrigin = "https://aircraft-designer.app";

function replaceSection(html: string, name: string, content: string): string {
  const start = `<!-- ${name}:start -->`;
  const end = `<!-- ${name}:end -->`;
  const first = html.indexOf(start);
  const last = html.indexOf(end, first + start.length);
  if (first < 0 || last < 0) throw new Error(`Missing template markers for ${name}`);
  return html.slice(0, first + start.length) + "\n" + content + "\n" + html.slice(last);
}

type PartPage=typeof tourPages[number];
const baseLessons=partLessons(A320CEO.wing.spanM,A320CEO.wing.areaM2,A320CEO.systems.seats,cabinRowsFor(A320CEO).length);
baseLessons.engines=engineLessons(A320CEO.engine);

function directory(part?:PartPage){
  const lessons=part?baseLessons[part.id]:[];
  const topics=tourPages.map(p=>`<li><a href="${p.path}">${escapeHtml(p.label)}</a></li>`).join("");
  return `<dialog id="tour-directory" aria-label="Каталог и описания">
    <form method="dialog"><strong>Aircraft Designer</strong><button>Закрыть</button></form>
    ${part?`<article><h2>${escapeHtml(part.label)} · Airbus A320ceo</h2>
      ${lessons.map(([name,text])=>`<h3>${escapeHtml(name)}</h3><p>${escapeHtml(text)}</p>`).join("")}</article>`:""}
    <a href="/">Все модели и конструктор</a>
    <h2>Как устроен Airbus A320ceo</h2><ul>${topics}</ul>
    <h2>Самолёты и компоновки</h2>
    <div id="directory-aircraft"></div>
  </dialog>`;
}

export function renderAircraftEditor(html: string, type?: string, part?:PartPage): string {
  const icao = type ?? "A320";
  const panel = `<details class="aircraft-passport aircraft-info" id="aircraft-details" data-aircraft-type="${icao}">
      ${renderAircraftDetails(icao)}
    </details>`;
  const page = replaceSection(replaceSection(html, "aircraft-info", panel), "tour-directory", directory(part));
  if(part){
    const name=part.id==="engines"?"Как работает двигатель CFM56-5B":part.id==="apu"?"Вспомогательная силовая установка (ВСУ)":part.label;
    const title=name+" — Airbus A320ceo в 3D | Aircraft Designer";
    const canonical=siteOrigin+part.path;
    const description=baseLessons[part.id][0][1];
    const schema={"@context":"https://schema.org","@type":"WebPage",name:title,url:canonical,description,inLanguage:"ru"};
    return replaceSection(page,"aircraft-metadata",`<title>${escapeHtml(title)}</title>
      <meta name="description" content="${escapeHtml(description)}">
      <link rel="canonical" href="${canonical}">
      <meta property="og:type" content="website">
      <meta property="og:title" content="${escapeHtml(title)}">
      <meta property="og:description" content="${escapeHtml(description)}">
      <meta property="og:url" content="${canonical}">
      <script type="application/ld+json">${JSON.stringify(schema).replaceAll("<","\\u003c")}</script>`)
      .replace("<h1>Aircraft Designer</h1>",`<h1>${escapeHtml(name)} · Airbus A320ceo</h1>`);
  }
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
        if (!aircraftTypeForPath(url.pathname) && !tourPageAt(url.pathname)) return next();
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
      return renderAircraftEditor(html, aircraftTypeForPath(context.path.split("?")[0]), tourPageAt(context.path.split("?")[0]));
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const entry = bundle["index.html"];
        if (entry?.type !== "asset" || typeof entry.source !== "string") this.error("Missing built editor HTML");
        for(const part of tourPages){
          this.emitFile({type:"asset",fileName:part.path.slice(1)+"index.html",
            source:renderAircraftEditor(entry.source,undefined,part)});
        }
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
