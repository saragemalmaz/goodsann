// Pre-renders each generated page: runs the page's own script in a simulated browser (jsdom)
// at build time and writes the drawn content into <main id="app-root">. Visitors and search
// engines then get the page content in the HTML itself; the script in the browser still runs
// and redraws the same content, adding the interactive behaviour.
// Usage: node scripts/prerender.js   (run by `npm run build`, after build-pages.js)
// If anything goes wrong for a page, that page is left as it was (drawn in the browser only).
const fs = require('fs');
const path = require('path');
let JSDOM, VirtualConsole;
try {
  ({ JSDOM, VirtualConsole } = require('jsdom'));
} catch {
  console.warn('Pre-render skipped: run `npm install` once to add jsdom. The pages still work (drawn in the browser).');
  process.exit(0);
}

const ROOT = path.join(__dirname, '..');
const SITE_URL = (process.env.SITE_URL || 'https://goodsanarge.com/').replace(/\/?$/, '/');

// Pages written by build-pages.js, from the sitemap it just wrote.
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
const pagePaths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].slice(SITE_URL.length));

const localScripts = {
  'blog-posts.js': fs.readFileSync(path.join(ROOT, 'blog-posts.js'), 'utf8'),
  'videos.js': fs.readFileSync(path.join(ROOT, 'videos.js'), 'utf8'),
};

const MARK_OPEN = '<main id="app-root"';
const appRootRe = /<main id="app-root"([^>]*)>[\s\S]*?<\/main>/;

function renderPage(html, url) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e.message));
  // Load the page without running its scripts; they are run below, in order, with browser stubs.
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole });
  const w = dom.window;
  // PRERENDER_DATE=YYYY-MM-DD draws date-based text (days left, past events) as of that day,
  // so a later rebuild of the same commit gives the same files. The browser recomputes it anyway.
  if (process.env.PRERENDER_DATE) {
    const fixed = new Date(`${process.env.PRERENDER_DATE}T12:00:00+03:00`).getTime();
    const RealDate = w.Date;
    w.Date = class extends RealDate {
      constructor(...a) { super(...(a.length ? a : [fixed])); }
      static now() { return fixed; }
    };
  }
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLMediaElement.prototype.play = () => Promise.resolve();
  w.HTMLMediaElement.prototype.pause = () => {};

  for (const s of [...w.document.querySelectorAll('script')]) {
    const src = s.getAttribute('src');
    if (src) {
      if (localScripts[src]) w.eval(localScripts[src]);
      continue; // external scripts (analytics, Lenis) are not needed to draw the page
    }
    if (s.type && s.type !== 'text/javascript' && s.type !== 'module') continue; // JSON-LD
    w.eval(s.textContent);
  }
  w.document.dispatchEvent(new w.Event('DOMContentLoaded', { bubbles: true }));
  w.dispatchEvent(new w.Event('DOMContentLoaded'));

  const root = w.document.getElementById('app-root');
  // Drawn without the fade-in, so the first paint shows the content at once.
  if (root) root.querySelectorAll('.page-animate').forEach((el) => el.classList.remove('page-animate'));
  const content = root ? root.innerHTML.trim() : '';
  const rootClass = root ? root.getAttribute('class') || '' : '';
  w.close();
  if (errors.length) throw new Error(errors[0]);
  if (!content || !/<h1[\s>]/.test(content)) throw new Error('no h1 drawn');
  return { content, rootClass };
}

let done = 0;
const failed = [];
for (const p of pagePaths) {
  const file = path.join(ROOT, p, 'index.html');
  if (!fs.existsSync(file)) continue;
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes(MARK_OPEN)) continue;
  try {
    const { content, rootClass } = renderPage(html, SITE_URL + p);
    // Keep the page's own <main> tag; only fill it. data-prerendered tells the script it is filled.
    const out = html.replace(appRootRe, () => `<main id="app-root" class="${rootClass}" data-prerendered>${content}</main>`);
    fs.writeFileSync(file, out);
    done++;
  } catch (e) {
    failed.push(`${p || '/'}: ${e.message}`);
  }
}
console.log(`Pre-rendered ${done} pages` + (failed.length ? `; left as is: ${failed.join('; ')}` : ''));
