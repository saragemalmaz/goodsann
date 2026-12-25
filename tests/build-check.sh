#!/usr/bin/env bash
# C6: the site builds, and the committed pages match a fresh build of src/template.html.
# Restores the committed files afterwards, so later checks test exactly what is live.
set -u
cd "$(dirname "$0")/.."
mkdir -p tests/results
log=$(mktemp)
# Pre-rendered pages show day counts, so build as of the day of the last commit (Turkey time).
export PRERENDER_DATE=$(TZ=Europe/Istanbul git log -1 --format=%cd --date=format-local:%Y-%m-%d)
if npm ci --no-audit --no-fund >"$log" 2>&1 && npm run build >>"$log" 2>&1; then
  # sitemap.xml carries the build date, so it always differs; leave it out.
  changed=$(git status --porcelain -- . ':!sitemap.xml' ':!tests' | awk '{print $2}' | tr '\n' ' ')
  if [ -z "$changed" ]; then
    ok=true; detail="Build succeeded and committed pages match it"
  else
    ok=false; detail="Build succeeded, but these committed files differ from a fresh build (run npm run build and commit): $changed"
  fi
else
  ok=false; detail="npm run build failed: $(tail -n 5 "$log" | tr '\n' ' ' | sed 's/"/\\"/g')"
fi
git checkout -- . ':!tests' ':!.github' 2>/dev/null
git clean -fdq -- . ':!tests' ':!.github' ':!node_modules' 2>/dev/null
printf '[{"id":"C6","ok":%s,"detail":"%s"}]\n' "$ok" "$detail" > tests/results/build.json
echo "C6 $ok: $detail"
