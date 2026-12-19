import {tourPages,tourPageAt} from '../web/tourPages.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderAircraftEditor, siteOrigin } from '../scripts/aircraft-pages.ts';
import { PRESETS, resolveFlightCostAircraft } from '../src/integration/flightcost.ts';
import { aircraftTypeForPath } from '../web/aircraftDetails.ts';

const shell = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
const sitemap = readFileSync(new URL('../web/public/sitemap.xml', import.meta.url), 'utf8');
const types = [...new Set(PRESETS.map(preset => preset.icao))].sort();
const featured = new Map([
  ['A320', ['Airbus A320ceo', 'a320ceo']],
  ['A20N', ['Airbus A320neo', 'a320neo']],
  ['B738', ['Boeing 737-800', 'b737-800']],
  ['B38M', ['Boeing 737 MAX 8', 'b737-8']],
  ['T204', ['Ту-214', 'tu214-ps90a']],
]);

test('canonical editor links are in the collapsed sidebar of the homepage', () => {
  const html = renderAircraftEditor(shell);
  const header = html.match(/<header class="bar"[^>]*>([\s\S]*?)<\/header>/)?.[1];
  assert.ok(header.includes('id="aircraft-picker"'));
  assert.ok(!header.includes('/ru/type/'));
  const catalog = html.match(/<details class="aircraft-info-catalog">([\s\S]*?)<\/details>/)?.[1];
  assert.ok(catalog);
  const paths = types.map(type => `/ru/type/${type}/`);
  const links = Array.from(catalog.matchAll(/<a href="([^"]+)">/g), ([, href]) => href);
  assert.deepEqual(links, paths);
  assert.deepEqual(Array.from(sitemap.matchAll(/<loc>(.*?)<\/loc>/g), ([, url]) => url),
    [`${siteOrigin}/`, ...paths.map(path => siteOrigin + path), ...tourPages.map(p=>siteOrigin+p.path)]);
});

test('type URLs render the editor and their closed, crawlable aircraft information', () => {
  const descriptions = new Set();
  for (const type of types) {
    const path = `/ru/type/${type}/`;
    const html = renderAircraftEditor(shell, type);
    assert.equal(aircraftTypeForPath(path), type);
    assert.ok(html.includes('<main id="viewport"'));
    assert.match(html, new RegExp(`<details [^>]+id="aircraft-details" data-aircraft-type="${type}">`));
    assert.equal([...html.matchAll(/rel="canonical" href="([^"]+)"/g)].length, 1);
    assert.ok(html.includes(`rel="canonical" href="${siteOrigin}${path}"`));
    assert.ok(html.includes(`flightcost.app/ru/type/${type}`));
    const description = html.match(/<meta name="description" content="([^"]+)">/)?.[1];
    assert.ok(description && !descriptions.has(description), type);
    descriptions.add(description);
    const entry = featured.get(type);
    if (!entry) continue;
    const [name, aircraftId] = entry;
    const initial = resolveFlightCostAircraft(new URLSearchParams({ ac: type }));
    assert.ok(!('error' in initial), initial.error);
    assert.equal(initial.preset.aircraftId, aircraftId);
    assert.ok(html.includes(`<title>${name} — `) && html.includes(`<h1>${name}</h1>`));
    const layouts = Array.from(html.matchAll(/<li><a href="([^"?]+\?[^\"]+)">/g), ([, href]) => {
      const url = new URL(href.replaceAll('&amp;', '&'), siteOrigin);
      assert.equal(url.pathname, path);
      const resolved = resolveFlightCostAircraft(url.searchParams);
      assert.ok(!('error' in resolved), resolved.error);
      return [resolved.preset.aircraftId, resolved.layout.id];
    });
    const expected = PRESETS.filter(preset => preset.icao === type)
      .flatMap(preset => preset.layouts.map(layout => [preset.aircraftId, layout.id]));
    assert.deepEqual(layouts, expected);
  }
});

test('all part lessons have static text, a canonical URL and crawlable links',()=>{
  const home=renderAircraftEditor(shell);
  assert.equal(new Set(tourPages.map(p=>p.path)).size,15);
  for(const part of tourPages){
    const html=renderAircraftEditor(shell,undefined,part);
    assert.equal(tourPageAt(part.path)?.id,part.id);
    assert.ok(home.includes(`href="${part.path}"`));
    assert.ok(html.includes(`rel="canonical" href="${siteOrigin}${part.path}"`));
    assert.equal(html.match(/<article>(.*?)<\/article>/s)[1].match(/<h3>/g).length,part.id==="engines"?5:4);
    assert.equal(JSON.parse(html.match(/application\/ld\+json">(.*?)<\/script>/s)[1]).url,siteOrigin+part.path);
  }
});
