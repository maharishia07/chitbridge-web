/**
 * e2e/walks-select.cjs — A PR WALKS THE SCREENS IT CHANGED; develop, batch/* and the nightly walk everything (cispeed, 29 Nov 2026).
 * OWNS      which browser walks a pull request runs: none when no served page, app file or walk tool changed; the walks that name a changed page when only pages changed; every walk when anything shared or unknown changed.
 * CALLED BY .github/workflows/walks.yml (the `select` job, pull_request only); by hand: node e2e/walks-select.cjs --base origin/develop
 * FLOW      git diff base...HEAD ──▶ shared / unknown file? ──▶ all; no walk-relevant file? ──▶ none; else each changed page or app file ──▶ the walk files that mention its name (a page nobody mentions = all) ──▶ mode + list
 * OWNER     cb-qa
 * CARD      qa/readability-guard
 *
 *   prints `mode=all|none|list` and `files=a.cjs,b.cjs` lines (the format of $GITHUB_OUTPUT)
 */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const E2E = __dirname, ROOT = path.join(E2E, '..');

/** a change to any of these can alter every walk: all of them run */
const SHARED = /^(public\/(app\/(core|shell|nav|boot|kit|ui)[^/]*\.js|[^/]+\.css|app\/[^/]+\.css|engine\/|till\.html|index\.html|vendor)|e2e\/(lib\/|run-shard|walks-select|walk-timings|package)|vendor\.lock\.json|package(-lock)?\.json|\.github\/(workflows\/walks\.yml|actions\/)|tools\/twin-ref\.sh|vercel\.json)/;
/** a file that can change what a walk sees at all */
const SERVED = /^(public\/|e2e\/|vendor\.lock\.json|\.github\/(workflows\/walks\.yml|actions\/)|tools\/twin-ref\.sh|vercel\.json)/;
/** the most walks a single changed file may reach before it counts as shared (a page nearly every walk opens) */
const TOO_MANY = 40;

/** every walk file of run-shard's list (the file names a shard may run) */
function walkFiles() {
  const listed = spawnSync(process.execPath, [path.join(E2E, 'run-shard.cjs'), '--list'], { encoding: 'utf8', windowsHide: true });
  return listed.status === 0 ? listed.stdout.split('\n').filter(Boolean) : [];
}

/** the walks whose text names this changed file (its page or script name without the folder) */
function walksNaming(changedFile, walks, texts) {
  const name = path.basename(changedFile);
  const stem = name.replace(/\.[a-z]+$/, '');
  return walks.filter((walk) => texts[walk].indexOf(name) >= 0 || (stem.length > 4 && texts[walk].indexOf(stem) >= 0));
}

/** { mode, files } for a list of changed files */
function select(changed, walks, texts) {
  if (changed.some((file) => SHARED.test(file))) return { mode: 'all', files: [] };
  if (!changed.some((file) => SERVED.test(file))) return { mode: 'none', files: [] };
  const wanted = new Set();
  for (const file of changed.filter((item) => SERVED.test(item))) {
    if (/^e2e\/[^/]+\.cjs$/.test(file) && walks.indexOf(path.basename(file)) >= 0) { wanted.add(path.basename(file)); continue; }
    if (!/^public\//.test(file)) return { mode: 'all', files: [] }; /* a tool or helper under e2e/ that is not a walk: unknown reach */
    const hit = walksNaming(file, walks, texts);
    if (!hit.length || hit.length > TOO_MANY) return { mode: 'all', files: [] };
    hit.forEach((walk) => wanted.add(walk));
  }
  return { mode: 'list', files: Array.from(wanted).sort() };
}

if (require.main === module) {
  const at = process.argv.indexOf('--base');
  const base = at >= 0 ? process.argv[at + 1] : 'origin/develop';
  const diff = spawnSync('git', ['diff', '--name-only', base + '...HEAD'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  const changed = diff.status === 0 ? diff.stdout.split('\n').filter(Boolean) : null;
  const walks = walkFiles();
  const texts = {};
  walks.forEach((walk) => { try { texts[walk] = fs.readFileSync(path.join(E2E, walk), 'utf8'); } catch (err) { texts[walk] = ''; /* a listed file that is missing: run-shard refuses it itself */ } });
  const chosen = changed && changed.length ? select(changed, walks, texts) : { mode: 'all', files: [] };
  console.log('mode=' + chosen.mode);
  console.log('files=' + chosen.files.join(','));
  console.error('walks-select: ' + (changed ? changed.length + ' changed file(s)' : 'no diff') + ' -> ' + chosen.mode + (chosen.mode === 'list' ? ' (' + chosen.files.length + ' of ' + walks.length + ' walks)' : ''));
}
module.exports = { select, walksNaming };
