/** Deterministic SSR type landing pages and sitemap for Caddy's static file_server. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { AIRCRAFT_PAGE_COPY } from './seo-aircraft-copy.mjs';
const root = resolve(import.meta.dirname, '..');
const data = JSON.parse(readFileSync(resolve(root, 'web/public/aircraft-configurations.v1.json'), 'utf8'));
const supported = new Map();
for (const p of data.aircraft) {
  if (!supported.has(p.icao)) supported.set(p.icao, []);
  supported.get(p.icao).push(p);
}
const escapeHtml = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"','&quot;');
const typePath = (icao) => `/ru/type/${icao}/`;
const modelLink = (profile, layout) => '/?' + new URLSearchParams({
  ac: profile.icao,
  engine: profile.engine,
  aircraft: profile.aircraftId,
  layout: layout.id,
});
const detailedStyles = `
.back {
  display: inline-block;
  margin-bottom: 1.75rem;
}
h1 {
  font-size: clamp(2rem, 7vw, 3.2rem);
  margin: 0 0 .45rem;
}
h2 { line-height: 1.3; }
.topic {
  font-size: 1.2rem;
  margin: .5rem 0 1rem;
  color: #c5d5df;
}
.open-model {
  display: inline-block;
  border-radius: 6px;
  padding: .65rem 1rem;
  margin: .35rem 0;
  background: #b9d875;
  color: #142230;
  font-weight: 650;
  text-decoration: none;
}
.open-model:hover { background: #c9e790; }
a:focus-visible {
  outline: 2px solid #e8f4ce;
  outline-offset: 3px;
}
.configs { margin: 2rem 0; }
.configs h3 { margin: 1rem 0 .25rem; }
.configs ul {
  margin: .25rem 0;
  padding-left: 1.35rem;
}
.configs li { padding: .2rem 0; }
footer {
  border-top: 1px solid #415464;
  padding-top: .45rem;
}
`;
const routes = ['https://aircraft-designer.app/'];
for (const [icao, configs] of [...supported].sort(([a],[b]) => a.localeCompare(b))) {
  const dest = `https://aircraft-designer.app${typePath(icao)}`;
  routes.push(dest);
  const copy = AIRCRAFT_PAGE_COPY[icao];
  const name = copy?.name ?? icao;
  const title = `${name} — ${copy?.topic ?? '3D-модель и компоновки'} | Aircraft Designer`;
  const heading = copy ? name : `${icao} — 3D-модель самолёта`;
  const flightCostLink = `<a href="https://flightcost.app/ru/type/${encodeURIComponent(icao)}">Паспорт и экономика ${escapeHtml(name)} на FlightCost</a>`;
  const seatCount = (layout) => layout.zones.reduce((n,z) => n + (z.rows-1)*z.seatsPerRow+(z.lastRowSeats??z.seatsPerRow),0);
  const desc = copy?.description ?? `${icao} — интерактивный инженерный конструктор самолёта. Поворот 3D-модели, выбор варианта двигателя и схемы салона, расчёт массы и ограничений.`;
  const items = (profile) => profile.layouts.map((layout) => {
    const label = copy ? layout.label : `${profile.engine} · ${layout.label} · ${seatCount(layout)} мест`;
    return `<li><a href="${escapeHtml(modelLink(profile, layout))}">${escapeHtml(label)}</a></li>`;
  }).join('\n');
  const variants = copy
    ? configs.map((profile) => [
      copy.profileLabels ? `<h3>${escapeHtml(copy.profileLabels[profile.aircraftId])}</h3>` : '',
      `<ul>${items(profile)}</ul>`,
    ].filter(Boolean).join('\n')).join('\n')
    : `<ul>${configs.map(items).join('\n')}</ul>`;
  const [defaultProfile] = configs;
  const defaultLayout = defaultProfile.layouts.find((layout) => layout.id === defaultProfile.defaultLayoutId);
  const intro = copy
    ? `<p class="topic">${escapeHtml(copy.topic)}</p>
<p>${escapeHtml(copy.intro)}</p>
<a class="open-model" href="${escapeHtml(modelLink(defaultProfile, defaultLayout))}">Открыть 3D-модель</a>
<h2>Что посмотреть в модели</h2>
<p>${escapeHtml(copy.example)}</p>`
    : `<p>${escapeHtml(desc)}</p>`;
  const related = copy?.related
    ? `<p>Для сравнения <a href="${typePath(copy.related)}">${escapeHtml(AIRCRAFT_PAGE_COPY[copy.related].name)}</a></p>`
    : '';
  const page = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(desc)}">
<link rel="canonical" href="${dest}"><meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(copy ? title : `${icao} — Aircraft Designer`)}"><meta property="og:url" content="${dest}">${copy ? `\n<meta property="og:description" content="${escapeHtml(desc)}">` : ''}
<style>body{margin:0;background:#142230;color:#dbe4ea;font:16px/1.65 system-ui,sans-serif}main{max-width:800px;margin:8vh auto;padding:0 20px}h1{line-height:1.2}a{color:#b9d875}li{padding:8px 0}aside{padding:12px 18px;border-left:3px solid #a9c95a;background:#1a2b3a}footer{margin-top:30px}${copy ? detailedStyles : ''}</style>
<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'SoftwareApplication','name':`Aircraft Designer — ${name}`,'applicationCategory':'DesignApplication','operatingSystem':'Web','url':dest,'description':desc})}</script>
</head><body><main>${copy ? '<a class="back" href="/">← Конструктор Aircraft Designer</a>' : '<a href="/">Aircraft Designer</a>'}<h1>${escapeHtml(heading)}</h1>${intro}${copy ? `
<section class="configs" aria-labelledby="configs-title">
<h2 id="configs-title">${copy.profileLabels ? 'Весовые варианты и схемы салона' : 'Схемы салона'}</h2>
${variants}
</section>` : `<h2>Доступные варианты</h2>${variants}`}
<aside>Компоновки салона являются плановыми пресетами инженерной модели, а не утверждёнными LOPA эксплуатантов. Числа расчёта не заменяют сертифицированные характеристики.</aside>
<footer><p>${flightCostLink}</p>${related}</footer>
</main></body></html>\n`;
  const path = resolve(root,`web/public/ru/type/${icao}/index.html`);
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,page);
}
writeFileSync(resolve(root,'web/public/sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+routes.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')+'\n</urlset>\n');
writeFileSync(resolve(root,'web/public/robots.txt'),'User-agent: *\nAllow: /\nSitemap: https://aircraft-designer.app/sitemap.xml\n');
console.log(`SEO: ${supported.size} type pages, ${routes.length} sitemap entries`);
