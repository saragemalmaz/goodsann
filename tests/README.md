# Automatic site checks

These checks turn the website audit's testing criteria (7 December 2026) into tests.
`.github/workflows/site-checks.yml` runs them every morning at 07:00 Turkey time, but only
when something on `main` changed since the last tested commit.

## What runs

| Script | Checks | Criteria |
| --- | --- | --- |
| `build-check.sh` | `npm run build` works and the committed pages match it | C6 |
| `static-checks.mjs` | Reads the files: static HTML content, real links, image sizes, script integrity, schema data, contact details, claims, titles, analytics, theme colours | C1, C2, C5, C8, C10, U4, U5, U9, U10, V1 |
| `site.spec.js` (Playwright + axe) | Six pages at 1300 px and 390 px: axe, contrast, keyboard, focus, skip link, modal, target size, headings, motion, alt text, language, reflow, lead form, deadlines, activities, text size, truncation, layout, page length, console errors; full-page screenshots | A1–A14, U1–U3, U6, U7, V3–V6, C7 |
| `lighthouse.mjs` | Lighthouse phone run on home and the TÜBİTAK page (median of 3) | C3, C4, C10 |
| `link-check.mjs` | Internal pages exist; external links are not 404/410 or dead domains | C9 |
| `report.mjs` | One result per criterion, compared with `known-failures.json` | |

U8, V2, V7, C11 and C12 still need a person; the report lists them as manual.

## Reading a run

Open the run under **Actions → Daily site checks**. The summary page shows a table of every
criterion. Screenshots, the Playwright results and the Lighthouse reports are in the
**site-check-results** download at the bottom of the run.

- **Known failures** (listed in `known-failures.json`) are shown as `fail (known)` and do not fail the run.
- **A new failure** (a criterion not in that list) fails the run and opens or updates the issue
  "Daily site checks: new failures".
- **Now passing**: when a known failure is fixed, the report says so. Remove its id from
  `known-failures.json` in the same pull request, so it can't quietly break again.

## Running locally

```bash
cd tests
npm ci
npx playwright install chromium      # once
npm run serve &                      # serves the site at http://localhost:4173/
./build-check.sh
node static-checks.mjs
npx playwright test
node lighthouse.mjs
node link-check.mjs
node report.mjs
```

`node report.mjs --update-known` rewrites `known-failures.json` with today's failures. Use it
only on purpose, for example after agreeing to accept a failure.
