// Lighthouse (phone settings) on the home page and one service page.
// Three runs per page; the median run by performance score is kept.
// Writes results/lighthouse.json: [{ id, ok, detail }] and the full reports in results/lighthouse/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import { chromium } from '@playwright/test';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(DIR, 'results');
fs.mkdirSync(path.join(OUT, 'lighthouse'), { recursive: true });

const BASE = process.env.SITE_URL || 'http://localhost:4173/';
const PAGES = [
  { name: 'home', path: '' },
  { name: 'service-tubitak', path: 'hizmet/tubitak/' },
];
const RUNS = +(process.env.LH_RUNS || 3);

const chromePath = process.env.CHROME_PATH || chromium.executablePath();
const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ['--headless=new', '--no-sandbox'] });

const results = [];
const add = (id, ok, detail) => results.push({ id, ok, detail });

try {
  for (const p of PAGES) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const r = await lighthouse(BASE + p.path, {
        port: chrome.port,
        output: 'html',
        onlyCategories: ['performance', 'seo'],
        logLevel: 'error',
      });
      runs.push(r);
    }
    runs.sort((a, b) => a.lhr.categories.performance.score - b.lhr.categories.performance.score);
    const { lhr, report } = runs[Math.floor(runs.length / 2)];
    fs.writeFileSync(path.join(OUT, 'lighthouse', `${p.name}.html`), report);

    const a = lhr.audits;
    const lcp = a['largest-contentful-paint'].numericValue / 1000;
    const cls = a['cumulative-layout-shift'].numericValue;
    const tbt = a['total-blocking-time'].numericValue;
    const perf = Math.round(lhr.categories.performance.score * 100);
    const seo = Math.round(lhr.categories.seo.score * 100);

    add('C3', lcp < 2.5 && cls < 0.1 && tbt < 200, `${p.name}: LCP ${lcp.toFixed(1)} s, CLS ${cls.toFixed(2)}, TBT ${Math.round(tbt)} ms`);
    add('C4', perf >= 90, `${p.name}: performance ${perf}`);
    add('C10', seo >= 90, `${p.name}: SEO ${seo}`);
  }
} finally {
  await chrome.kill();
}

fs.writeFileSync(path.join(OUT, 'lighthouse.json'), JSON.stringify(results, null, 2));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.id}: ${r.detail}`);
