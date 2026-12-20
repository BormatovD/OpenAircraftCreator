import { enginePages } from '../web/enginePages.ts';
import { tourPages } from '../web/tourPages.ts';
import { writeFileSync } from 'node:fs';
import { siteOrigin } from './aircraft-pages.ts';
import { aircraftPagePath, aircraftPageTypes } from '../web/aircraftDetails.ts';

const urls = ['/', ...aircraftPageTypes.map(aircraftPagePath), ...[...tourPages, ...enginePages].map(p=>p.path)].map(path => siteOrigin + path);
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map(url => `  <url><loc>${url}</loc></url>`),
  '</urlset>',
  '',
].join('\n');
writeFileSync(new URL('../web/public/sitemap.xml', import.meta.url), sitemap);
writeFileSync(new URL('../web/public/robots.txt', import.meta.url),
  `User-agent: *\nAllow: /\nSitemap: ${siteOrigin}/sitemap.xml\n`);
console.log(`SEO: ${urls.length} editor URLs in sitemap`);
