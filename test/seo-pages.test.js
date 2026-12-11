import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PRESETS, resolveFlightCostAircraft } from '../src/integration/flightcost.ts';

const origin = 'https://aircraft-designer.app';
const web = new URL('../web/', import.meta.url);
const read = (path) => readFileSync(new URL(path, web), 'utf8');
const sitemap = Array.from(read('public/sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g), ([, url]) => url);
const featured = new Map([
  ['A320', ['Airbus A320ceo', 'a320ceo']],
  ['A20N', ['Airbus A320neo', 'a320neo']],
  ['B738', ['Boeing 737-800', 'b737-800']],
  ['B38M', ['Boeing 737 MAX 8', 'b737-8']],
  ['T204', ['Ту-214', 'tu214-ps90a']],
]);

test('the homepage links to every canonical type page in static HTML', () => {
  const homepage = read('index.html');
  const nav = homepage.match(/<nav class="aircraft-links"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav, 'aircraft catalog is present in the homepage source');
  const links = Array.from(nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g), ([, href, label]) => ({ href, label }));
  const types = [...new Set(PRESETS.map((preset) => preset.icao))];
  const expected = types.map((type) => `/ru/type/${type}/`).sort();
  assert.deepEqual(links.map(({ href }) => href).sort(), expected);
  assert.deepEqual([...sitemap].sort(), [`${origin}/`, ...expected.map((path) => origin + path)].sort());

  for (const [type, [name]] of featured) {
    assert.equal(links.find(({ href }) => href === `/ru/type/${type}/`).label, name);
  }
  for (const type of types) {
    const html = read(`public/ru/type/${type}/index.html`);
    assert.ok(html.includes(`rel="canonical" href="${origin}/ru/type/${type}/"`));
    assert.ok(html.includes(`flightcost.app/ru/type/${type}`));
    assert.ok(html.includes('не утверждёнными LOPA'));
  }
});

test('featured pages have unique metadata and launch the intended model and presets', () => {
  const descriptions = new Set();
  for (const [type, [name, aircraftId]] of featured) {
    const html = read(`public/ru/type/${type}/index.html`);
    assert.ok(html.includes(`<title>${name} — `));
    assert.ok(html.includes(`<h1>${name}</h1>`));
    const description = html.match(/<meta name="description" content="([^"]+)">/)?.[1];
    assert.ok(description && !descriptions.has(description), name);
    descriptions.add(description);

    const primary = html.match(/class="open-model" href="([^"]+)"/)?.[1];
    assert.ok(primary, name);
    const launch = (href) => {
      const url = new URL(href.replaceAll('&amp;', '&'), origin);
      assert.equal(url.pathname, '/');
      const resolved = resolveFlightCostAircraft(url.searchParams);
      assert.ok(!('error' in resolved), resolved.error);
      assert.equal(resolved.preset.icao, type);
      return resolved;
    };
    const initial = launch(primary);
    assert.equal(initial.preset.aircraftId, aircraftId);
    assert.equal(initial.layout.id, initial.preset.defaultLayoutId);

    const actual = Array.from(html.matchAll(/<li><a href="([^"]+)">/g), ([, href]) => {
      const { preset, layout } = launch(href);
      return [preset.aircraftId, layout.id];
    });
    const expected = PRESETS.filter((preset) => preset.icao === type)
      .flatMap((preset) => preset.layouts.map((layout) => [preset.aircraftId, layout.id]));
    assert.deepEqual(actual, expected);
  }
});
