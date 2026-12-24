// Generates one HTML file per page from src/template.html so the site has clean
// addresses (e.g. /hakkimizda/, /hizmet/tubitak/) on static hosting like GitHub Pages.
// Usage: node scripts/build-pages.js   (run via `npm run build`)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
// Public address of the site root. Change this if the site moves to its own domain.
const SITE_URL = (process.env.SITE_URL || 'https://goodsanarge.com/').replace(/\/?$/, '/');

const template = fs.readFileSync(path.join(ROOT, 'src/template.html'), 'utf8');

const DEFAULT_DESCRIPTION =
  'İNOMAX Ar-Ge Danışmanlık: TÜBİTAK, KOSGEB, uluslararası programlar, yatırım teşvikleri ve ihracat desteklerinde uçtan uca kurumsal danışmanlık.';

const pages = [
  { path: '', title: 'İNOMAX | Ar-Ge, Hibe ve Teşvik Danışmanlığı', description: DEFAULT_DESCRIPTION },
  { path: 'hizmetlerimiz/', title: 'Hizmetlerimiz | İNOMAX', description: 'TÜBİTAK, KOSGEB, uluslararası programlar, yatırım ve bölgesel destekler, ihracat, dijital dönüşüm ve Ar-Ge/Tasarım Merkezi danışmanlığı.' },
  { path: 'hakkimizda/', title: 'Hakkımızda | İNOMAX', description: 'İNOMAX Ar-Ge Danışmanlık: ekibimiz, kurucumuz, referanslarımız ve iş birliklerimiz.' },
  { path: 'aktiviteler/', title: 'Aktiviteler | İNOMAX', description: 'İNOMAX eğitimleri: teknopark, sanayi odası ve kurumlarda verdiğimiz Ar-Ge, hibe ve teşvik eğitimleri.' },
  { path: 'blog/', title: 'Blog | İNOMAX', description: 'Sara Gemalmaz\'ın Ar-Ge, hibe ve teşvik yazıları.' },
  { path: 'videolar/', title: 'Videolar | İNOMAX', description: 'Destek programlarını ve süreçlerimizi anlatan tanıtım videoları.' },
  { path: 'iletisim/', title: 'İletişim | İNOMAX', description: 'İNOMAX Ar-Ge Danışmanlık ile telefon, WhatsApp veya e-posta üzerinden iletişime geçin. Ankara, Söğütözü.' },
];

// Service detail pages: run the template's data section (it builds the final services list at load time).
const vm = require('vm');
const start = template.indexOf('const servicesData = [');
const end = template.indexOf('    let currentRoute', start);
const sandbox = { window: {}, document: { getElementById: () => null, querySelectorAll: () => [] }, console };
const servicesData = vm.runInNewContext(template.slice(start, end) + '\n;servicesData', sandbox);

// Search results show about 60 characters of a title: cut long post titles at a word.
function shortTitle(t) {
  const full = `${t} | İNOMAX`;
  if (full.length <= 60) return full;
  if (t.length <= 60) return t;
  const cut = t.slice(0, 59);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s:,;–-]+$/, '') + '…';
}

// Blog posts (blog-posts.js) get their own addresses: /blog/<slug>/
const blogWindow = { addEventListener: () => {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'blog-posts.js'), 'utf8'), { window: blogWindow, location: {}, navigator: {} });
for (const post of blogWindow.BLOG_POSTS || []) {
  pages.push({ path: `blog/${post.slug}/`, title: shortTitle(post.title), description: post.summary || DEFAULT_DESCRIPTION });
}
for (const s of servicesData) {
  pages.push({
    path: `hizmet/${s.slug}/`,
    title: `${s.seoTitle || s.title || s.name} | İNOMAX`,
    description: s.shortDesc,
  });
}

// Version tag for the stylesheet so browsers fetch the new CSS after each change.
const CSS_VERSION = require('crypto').createHash('md5')
  .update(fs.readFileSync(path.join(ROOT, 'assets/styles.css'))).digest('hex').slice(0, 8);

const escapeAttr = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// The home page's hero photo is the largest element on first load. It is drawn by JavaScript,
// so the browser only finds it late: preload it on the home page only.
const HERO_PRELOAD = '<link rel="preload" as="image" href="assets/img/hero-800.webp" ' +
  'imagesrcset="assets/img/hero-800.webp 800w, assets/img/hero-1400.webp 1400w, assets/img/hero-2200.webp 2200w" ' +
  'imagesizes="100vw" fetchpriority="high" />';

function render({ base, title, description, canonical, home = false }) {
  return template
    .replaceAll('{{HERO_PRELOAD}}', home ? HERO_PRELOAD : '')
    .replaceAll('{{BASE}}', base)
    .replaceAll('{{TITLE}}', escapeAttr(title))
    .replaceAll('{{DESCRIPTION}}', escapeAttr(description))
    .replaceAll('{{CANONICAL}}', canonical)
    .replace('href="assets/styles.css"', `href="assets/styles.css?v=${CSS_VERSION}"`);
}

for (const page of pages) {
  const depth = page.path.split('/').filter(Boolean).length;
  const base = depth === 0 ? './' : '../'.repeat(depth);
  const outDir = path.join(ROOT, page.path);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, 'index.html'),
    render({ base, title: page.title, description: page.description, canonical: SITE_URL + page.path, home: page.path === '' })
  );
}

// Old service addresses: serve the new page there too (the app then switches the address bar
// to the new address; the canonical link points search engines to it).
const LEGACY_SERVICE_SLUGS = { 'yatirim-tesvik': 'yatirim-bolgesel', 'hamle': 'yatirim-bolgesel', 'teknopark': 'teknoparklar', 'tkdk-ipard': 'ipard' };
for (const [oldSlug, newSlug] of Object.entries(LEGACY_SERVICE_SLUGS)) {
  const target = pages.find((p) => p.path === `hizmet/${newSlug}/`);
  if (!target) continue;
  const outDir = path.join(ROOT, 'hizmet', oldSlug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, 'index.html'),
    render({ base: '../../', title: target.title, description: target.description, canonical: SITE_URL + target.path })
  );
}

// 404 page: GitHub Pages serves it for unknown addresses; it shows the homepage.
fs.writeFileSync(
  path.join(ROOT, '404.html'),
  render({ base: new URL(SITE_URL).pathname, title: pages[0].title, description: DEFAULT_DESCRIPTION, canonical: SITE_URL })
);

const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(
  path.join(ROOT, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map((p) => `  <url>\n    <loc>${SITE_URL}${p.path}</loc>\n    <lastmod>${today}</lastmod>\n  </url>\n`).join('') +
    '</urlset>\n'
);
fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);

console.log(`Built ${pages.length} pages + 404.html for ${SITE_URL}`);
