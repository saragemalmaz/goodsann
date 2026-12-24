# GOODSAN web sitesi

Live: https://goodsanarge.com/ (Cloudflare Worker serving this repository's GitHub Pages build of `main`).
https://www.inomaxdanismanlik.com redirects there.

This repository (`saragemalmaz/goodsann`) is the source of the live site. `arifarinmis/goodsan` is an
older copy that is no longer published; don't edit it.

## Editing

Edit **`src/template.html`**, not the generated `index.html` files. Then rebuild:

```bash
npm install      # first time only
npm run build    # compiles assets/styles.css and generates every page
```

Commit the template together with the generated files (`index.html`, `*/index.html`,
`404.html`, `assets/styles.css`, `sitemap.xml`, `robots.txt`).

To preview with clean addresses, run `npm run preview` and open http://localhost:8080/.
Opening `index.html` straight from disk also works; addresses then use `#hakkimizda` style.

## How pages work

The site is a single-page app. `scripts/build-pages.js` writes a copy of the template for
every page (`hakkimizda/`, `hizmet/tubitak/`, ...) with its own title, description and
canonical URL, so each address is a real file that GitHub Pages can serve. `scripts/prerender.js` then runs
the page script in jsdom and writes each page's content into `<main id="app-root">`, so the
HTML already holds the content; the script in the browser redraws it and adds the behaviour.

`SITE_URL` in `scripts/build-pages.js` is https://goodsanarge.com/.
