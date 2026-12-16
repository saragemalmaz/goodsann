// C9: internal links point at files that exist; external links are not gone.
// External links count as broken only on 404/410 or when the domain does not resolve.
// Timeouts and bot blocks (403, 429, 5xx) are listed as warnings, since government
// sites often block automated requests.
// Writes results/links.json: [{ id, ok, detail }]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'tests/results');
fs.mkdirSync(OUT, { recursive: true });
const template = fs.readFileSync(path.join(ROOT, 'src/template.html'), 'utf8');

// Internal links: every href in the template is relative to the site root (<base href>).
const internal = [...new Set([...template.matchAll(/href="([^"]+)"/g)].map((m) => m[1]))]
  .filter((h) => !/^(https?:|mailto:|tel:|#|javascript:)/.test(h) && !h.includes('${') && !h.includes('{{'));
const slugs = [...template.matchAll(/"slug":\s*"([^"]+)"/g)].map((m) => `hizmet/${m[1]}/`);
const missing = [];
for (const h of [...internal, ...slugs]) {
  const clean = h.split(/[?#]/)[0];
  const p = path.join(ROOT, clean);
  const ok = fs.existsSync(clean.endsWith('/') || clean === './' ? path.join(p, 'index.html') : p);
  if (!ok) missing.push(h);
}

// External links shown to visitors.
const SKIP = /www\.w3\.org\/2000|fonts\.(googleapis|gstatic)\.com|schema\.org|linkedin\.com\/sharing|cdn\.jsdelivr\.net/;
const external = [...new Set((template.match(/https?:\/\/[^\s"'`<>)\\]+/g) || []).map((u) => u.replace(/[.,;]+$/, '')))]
  .filter((u) => !SKIP.test(u) && !u.includes('${'));

async function check(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
        headers: { 'user-agent': 'Mozilla/5.0 (site link check)', accept: 'text/html,*/*' },
      });
      return { url, status: res.status };
    } catch (e) {
      const code = e.cause?.code || e.name;
      if (code === 'ENOTFOUND') return { url, status: 'DNS' };
      if (attempt === 1) return { url, status: code };
    }
  }
}

const checked = [];
const queue = [...external];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) checked.push(await check(queue.shift()));
}));

const broken = checked.filter((c) => [404, 410, 'DNS'].includes(c.status));
const warn = checked.filter((c) => !broken.includes(c) && !(typeof c.status === 'number' && c.status < 400));

const detail = [
  `${internal.length + slugs.length} internal and ${external.length} external links checked`,
  missing.length ? `missing pages: ${missing.join(', ')}` : '',
  broken.length ? `broken: ${broken.map((b) => `${b.url} (${b.status})`).join(', ')}` : '',
  warn.length ? `could not confirm (not counted): ${warn.map((b) => `${b.url} (${b.status})`).join(', ')}` : '',
].filter(Boolean).join('; ');

const results = [{ id: 'C9', ok: missing.length === 0 && broken.length === 0, detail }];
fs.writeFileSync(path.join(OUT, 'links.json'), JSON.stringify(results, null, 2));
console.log(`${results[0].ok ? 'PASS' : 'FAIL'} C9: ${detail}`);
