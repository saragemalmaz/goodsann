// Combines every check into one pass/fail line per criterion and compares with known-failures.json.
// The run fails only on a regression (a criterion that is not a known failure now fails)
// or when a check could not run.
//   node report.mjs                 write results/report.md (+ GitHub job summary), exit 1 on regression
//   node report.mjs --update-known  also rewrite known-failures.json with today's failures
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const RES = path.join(DIR, 'results');
const readJson = (p, fallback) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fallback);

const { criteria } = readJson(path.join(DIR, 'criteria.json'));
const knownFile = path.join(DIR, 'known-failures.json');
const knownDoc = readJson(knownFile, { known: [] });
const known = new Set(knownDoc.known);

// Results from the file-based checks: [{ id, ok, detail }]
const results = [];
for (const f of ['static.json', 'lighthouse.json', 'links.json', 'build.json']) {
  results.push(...readJson(path.join(RES, f), []));
}

// Results from the browser checks (Playwright JSON report).
const pw = readJson(path.join(RES, 'playwright.json'), null);
const strip = (s) => (s || '').replace(/\x1b\[[0-9;]*m/g, '');
function walk(suite) {
  for (const spec of suite.specs || []) {
    const id = /^\[([A-Z]\d+)\]/.exec(spec.title)?.[1];
    if (!id) continue;
    for (const t of spec.tests) {
      const r = t.results[t.results.length - 1];
      if (!r || r.status === 'skipped') continue;
      const ok = r.status === 'passed';
      let why = '';
      if (!ok) {
        const lines = strip(r.error?.message).split('\n');
        const head = lines[0].replace(/^Error:\s*/, '');
        const items = lines.filter((l) => /^\+\s{2,}\S/.test(l)).map((l) => l.replace(/^\+\s+/, '').replace(/,$/, ''));
        const received = lines.find((l) => /^Received:/.test(l.trim()))?.trim();
        why = [/^expect\(/.test(head) ? '' : head, ...items.slice(0, 8), received].filter(Boolean).join(' · ');
      }
      results.push({ id, ok, detail: `${t.projectName}: ${spec.title.replace(/^\[[A-Z]\d+\]\s*/, '')}${why ? ` (${why.slice(0, 200)})` : ''}` });
    }
  }
  (suite.suites || []).forEach(walk);
}
if (pw) pw.suites.forEach(walk);

const rows = criteria.map((c) => {
  const rs = results.filter((r) => r.id === c.id);
  let status;
  if (c.manual) status = 'manual';
  else if (rs.length === 0) status = 'not run';
  else status = rs.every((r) => r.ok) ? 'pass' : 'fail';
  const failing = rs.filter((r) => !r.ok);
  const detail = (failing.length ? failing : rs).map((r) => r.detail).join('; ');
  return { ...c, status, detail, regression: status === 'fail' && !known.has(c.id), fixed: status === 'pass' && known.has(c.id) };
});

const count = (s) => rows.filter((r) => r.status === s).length;
const regressions = rows.filter((r) => r.regression);
const fixed = rows.filter((r) => r.fixed);
const notRun = rows.filter((r) => r.status === 'not run');
const esc = (s) => (s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n)}…` : s);
const icon = { pass: '✅ pass', fail: '❌ fail', manual: '👤 manual', 'not run': '⚠️ not run' };

const sha = (process.env.GITHUB_SHA || '').slice(0, 7);
let md = `# Daily site checks${sha ? ` for ${sha}` : ''}\n\n`;
md += `${count('pass')} pass, ${count('fail')} fail (${regressions.length} new), ${count('not run')} not run, ${count('manual')} need a person.\n\n`;
if (regressions.length) {
  md += `## New failures\n\nThese passed before (or are not in \`tests/known-failures.json\`) and now fail.\n\n| ID | Criterion | What failed |\n| --- | --- | --- |\n`;
  md += regressions.map((r) => `| ${r.id} | ${esc(r.title)} | ${esc(cut(r.detail, 600))} |`).join('\n') + '\n\n';
}
if (fixed.length) {
  md += `## Now passing\n\nRemove these from \`tests/known-failures.json\` so they stay fixed: ${fixed.map((r) => r.id).join(', ')}.\n\n`;
}
if (notRun.length) {
  md += `## Checks that did not run\n\n${notRun.map((r) => r.id).join(', ')}. See the job log.\n\n`;
}
md += `## All criteria\n\n| ID | Area | Criterion | Result | Details |\n| --- | --- | --- | --- | --- |\n`;
md += rows.map((r) => `| ${r.id} | ${r.area} | ${esc(r.title)} | ${icon[r.status]}${r.status === 'fail' && !r.regression ? ' (known)' : ''} | ${esc(cut(r.manual ? 'Checked by a person' : r.detail, 300))} |`).join('\n') + '\n';

fs.mkdirSync(RES, { recursive: true });
fs.writeFileSync(path.join(RES, 'report.md'), md);
fs.writeFileSync(path.join(RES, 'summary.json'), JSON.stringify({
  pass: count('pass'), fail: count('fail'), regressions: regressions.map((r) => r.id), fixed: fixed.map((r) => r.id), notRun: notRun.map((r) => r.id),
}, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);

if (process.argv.includes('--update-known')) {
  knownDoc.known = rows.filter((r) => r.status === 'fail').map((r) => r.id);
  fs.writeFileSync(knownFile, JSON.stringify(knownDoc, null, 2) + '\n');
  console.log(`known-failures.json now lists: ${knownDoc.known.join(', ')}`);
}

console.log(md);
process.exit(regressions.length || notRun.length ? 1 : 0);
