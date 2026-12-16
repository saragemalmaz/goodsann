// Checks that read the repository files directly (no browser).
// Writes results/static.json: [{ id, ok, detail }]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'tests/results');
fs.mkdirSync(OUT, { recursive: true });

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const template = read('src/template.html');
const results = [];
const add = (id, ok, detail) => results.push({ id, ok, detail });

// Every generated page (one per address), found by walking the repo.
function findPages(dir = ROOT, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'tests', 'src', 'assets', 'scripts', '.github'].includes(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...findPages(path.join(dir, e.name), r));
    else if (e.name === 'index.html') out.push(r);
  }
  return out;
}
const pages = findPages();
// Old addresses kept only as copies of a newer page (see LEGACY_SERVICE_SLUGS in the build script).
const legacy = /LEGACY_SERVICE_SLUGS = \{([^}]*)\}/.exec(read('scripts/build-pages.js'))?.[1] || '';
const legacySlugs = [...legacy.matchAll(/'([^']+)':/g)].map((m) => `hizmet/${m[1]}/index.html`);
const livePages = pages.filter((p) => !legacySlugs.includes(p));

// C1: the page's own h1 is in the HTML before any script runs.
{
  const missing = livePages.filter((p) => {
    const html = read(p);
    const main = /<main[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] || '';
    return !/<h1[\s>]/.test(main);
  });
  add('C1', missing.length === 0, missing.length ? `${missing.length} of ${livePages.length} pages have no h1 inside <main> without JavaScript` : `All ${livePages.length} pages have content in static HTML`);
}

// C2: navigation done with real links.
{
  const navButtons = (template.match(/<button[^>]*onclick="[^"]*navigateTo[^"]*"/g) || []).length;
  const roleLinks = (template.match(/role="link"/g) || []).length;
  add('C2', navButtons === 0 && roleLinks === 0, `${navButtons} navigation buttons, ${roleLinks} role="link" elements in src/template.html`);
}

// C5: image files under 200 KB.
{
  const big = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
      const r = `${d}/${e.name}`;
      if (e.isDirectory()) walk(r);
      else if (/\.(jpe?g|png|webp|avif|gif)$/i.test(e.name)) {
        const kb = Math.round(fs.statSync(path.join(ROOT, r)).size / 1024);
        if (kb > 200) big.push(`${r} (${kb} KB)`);
      }
    }
  };
  walk('assets');
  add('C5', big.length === 0, big.length ? `Over 200 KB: ${big.join(', ')}` : 'All images under 200 KB');
}

// C8: external scripts carry an integrity hash.
{
  const ext = [...template.matchAll(/<script[^>]*src="(https?:[^"]+)"[^>]*>/g)];
  // Analytics scripts that change over time can't carry a fixed hash; they are allowed if loaded with defer/async.
  const NO_SRI_OK = /^https:\/\/(cloud\.umami\.is|plausible\.io)\//;
  const bad = ext
    .filter((m) => !/integrity=/.test(m[0]) && !(NO_SRI_OK.test(m[1]) && /\s(defer|async)[\s>=]/.test(m[0])))
    .map((m) => m[1]);
  add('C8', bad.length === 0, bad.length ? `No integrity hash: ${bad.join(', ')}` : `${ext.length} external scripts, all with integrity`);
}

// Emails and web domains used anywhere on the site.
const emails = [...new Set((template.match(/[\w.+-]+@[a-z0-9-]+(?:\.[a-z]{2,})+/gi) || []).map((e) => e.toLowerCase()))];
const emailDomains = [...new Set(emails.map((e) => e.split('@')[1]))];

// C10 (schema part): JSON-LD parses and its email is one the site shows.
{
  const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(template)?.[1];
  let ok = false;
  let detail = 'No schema.org data found';
  if (ld) {
    try {
      const data = JSON.parse(ld);
      const footer = /<footer[\s\S]*?<\/footer>/.exec(template)?.[0] || '';
      const footerEmail = /mailto:([^"]+)/.exec(footer)?.[1];
      ok = !!data.email && data.email === footerEmail;
      detail = ok ? `Schema data valid; email ${data.email} matches the footer` : `Schema email ${data.email} does not match footer email ${footerEmail}`;
    } catch (e) {
      detail = `Schema data does not parse: ${e.message}`;
    }
  }
  add('C10', ok, detail);
}

// U4: one email domain, and website links on the same domain.
{
  const sites = [...new Set([...template.matchAll(/href="https?:\/\/(?:www\.)?([\w-]+\.[\w.]+)"[^>]*>\s*www\./g)].map((m) => m[1]))];
  const domains = [...new Set([...emailDomains, ...sites])];
  add('U4', domains.length <= 1, `Email addresses: ${emails.join(', ') || 'none'}; website links: ${sites.join(', ') || 'none'}`);
}

// U5: experience claims agree.
{
  const years = [...new Set([...template.matchAll(/(\d+)\s+yılı aşkın/g)].map((m) => m[1]))];
  add('U5', years.length <= 1, `"N yılı aşkın" values found: ${years.join(', ') || 'none'}`);
}

// U9: titles and descriptions.
{
  const problems = [];
  const titles = new Map();
  const descs = new Map();
  for (const p of livePages) {
    const html = read(p);
    const t = /<title>([^<]*)<\/title>/.exec(html)?.[1]?.trim() || '';
    const d = /<meta name="description" content="([^"]*)"/.exec(html)?.[1]?.trim() || '';
    const dec = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<');
    if (!t) problems.push(`${p}: no title`);
    else if (dec(t).length > 60) problems.push(`${p}: title ${dec(t).length} chars`);
    if (!d) problems.push(`${p}: no description`);
    else if (dec(d).length > 160) problems.push(`${p}: description ${dec(d).length} chars`);
    if (p !== '404.html') {
      titles.set(t, [...(titles.get(t) || []), p]);
      descs.set(d, [...(descs.get(d) || []), p]);
    }
  }
  for (const [t, ps] of titles) if (ps.length > 1) problems.push(`Same title on ${ps.join(', ')}`);
  for (const [d, ps] of descs) if (ps.length > 1) problems.push(`Same description on ${ps.join(', ')}`);
  add('U9', problems.length === 0, problems.length ? problems.join('; ') : `${livePages.length} pages checked`);
}

// U10: an analytics tag is present.
{
  const found = /googletagmanager|gtag\(|plausible\.io|umami|matomo|clarity\.ms|cloudflareinsights/i.test(template);
  add('U10', found, found ? 'Analytics tag found' : 'No analytics tag found');
}

// V1: no raw hex colours in Tailwind classes.
{
  const raw = [...new Set(template.match(/[a-z-]+-\[#[0-9A-Fa-f]{3,8}\](?:\/\d+)?/g) || [])];
  add('V1', raw.length === 0, raw.length ? `${raw.length} raw colour classes, e.g. ${raw.slice(0, 5).join(', ')}` : 'Only theme colours used');
}

fs.writeFileSync(path.join(OUT, 'static.json'), JSON.stringify(results, null, 2));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.id}: ${r.detail}`);
