#!/usr/bin/env node
'use strict';
/**
 * tools/stamp-build.cjs — THE ONE WRITER OF CB_BUILD (CIFIX, 29 Nov 2026, class 2).
 * OWNS      the `const CB_BUILD = '<date><letters>'` line in public/app.html: it is stamped ONCE on develop (the seams-regen job in .github/workflows/ci.yml),
 *           not by every PR, so two PRs never collide on that line. e2e/cb-build-guard.cjs still judges a stale stamp (a WARNING on a PR, red on main and batch/*).
 * CALLED BY .github/workflows/ci.yml (job seams-regen, push to develop) · toolset/integrate-cbbuild.cjs bump does the same by hand for a merge round.
 *   node tools/stamp-build.cjs [--root DIR] [--if-stale]   set CB_BUILD to <today><next letter>; --if-stale: only when cb-build-guard (strict) says a versioned file changed since the last stamp
 * FLOW      ci.yml job seams-regen (push to develop) ──▶ node tools/stamp-build.cjs --if-stale ──▶ cb-build-guard says stale? ──▶ nextStamp ──▶ rewrite the CB_BUILD line ──▶ bot commit
 * OWNER     cb-platform
 * CARD      qa/readability-guard
 * The date never goes back before the stamp already in the file; a, b .. z, aa .. az follow within one day.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

/** the letters that follow `l`: a, b .. z, aa .. az (empty gives a) */
function nextLetter(l) {
  if (!l) return 'a';
  let n = l.split('').map((c) => c.charCodeAt(0) - 96).reduce((a, d) => a * 26 + d, 0) + 1;
  let s = '';
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(97 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** the stamp that follows `text`'s stamp on `today` (YYYY-MM-DD); null when the line is missing */
function nextStamp(text, today) {
  const m = /(const CB_BUILD =\s*\n?\s*')(\d{4}-\d{2}-\d{2})([a-z]{0,2})(')/.exec(text);
  if (!m) return null;
  const date = m[2] > today ? m[2] : today;
  return { match: m, from: m[2] + m[3], to: date + (date === m[2] ? nextLetter(m[3]) : 'a') };
}

/** CLI: stamp CB_BUILD in the --root checkout (default this repo); returns the exit code */
function main(args) {
  const rootAt = args.indexOf('--root');
  const root = path.resolve(rootAt > -1 ? args[rootAt + 1] : path.join(__dirname, '..'));
  if (args.includes('--if-stale')) {
    const guard = spawnSync(process.execPath, [path.join(root, 'e2e', 'cb-build-guard.cjs')], { cwd: root, encoding: 'utf8', env: Object.assign({}, process.env, { CB_GENERATED: 'strict', CB_BUILD_GUARD_ROOT: root }) });
    if (guard.status === 0) { console.log('CB_BUILD is current: nothing to stamp'); return 0; }
  }
  const file = path.join(root, 'public', 'app.html');
  const text = fs.readFileSync(file, 'utf8');
  const next = nextStamp(text, new Date().toISOString().slice(0, 10));
  if (!next) { console.log('no CB_BUILD line found in public/app.html'); return 1; }
  fs.writeFileSync(file, text.replace(next.match[0], next.match[1] + next.to + next.match[4]));
  console.log('CB_BUILD ' + next.from + ' -> ' + next.to);
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { nextLetter, nextStamp };
