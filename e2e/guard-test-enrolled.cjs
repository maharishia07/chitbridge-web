#!/usr/bin/env node
/* e2e/guard-test-enrolled.cjs — a test file that NO runner reaches fails here (13 Dec 2026; PM/DEVRED-TESTS-TRIAGE-1213.md).
 *
 * WHY       27 of 28 web test files that were red on develop sat in no CI step and no pack, so develop stayed green while they rotted.
 * RULE      every tests/*.test.cjs, e2e/*.test.cjs and e2e/guard-*.cjs / *-guard.cjs must be reached by a ci.yml / walks.yml / e2e.yml step,
 *           the ONE test library (toolset/test-library.cjs, which also reads packs.json and run-shard.cjs), or sit in e2e/test-enrol.baseline.json
 *           as a named exception: `unenrolled` (todays debt, grouped, may only shrink) or `retired` ("retired/manual, reason").
 * READER    not a second inventory: with the toolset beside (CB_TOOLSET, ../toolset, C:/dev/toolset) it RUNS the library on this checkout and reads
 *           its levels (none / manual = unreached). Without it (CI has no docs checkout) it reads only the workflow files for file names, and
 *           trusts the baseline's `library_only` list (files the library reached by pack or caller on the day --write ran; also derived, never typed).
 * RATCHET   a new unreached file fails; a baseline entry that is now reached fails too ("remove it"), so the list only shrinks.
 *           `node e2e/guard-test-enrolled.cjs --write` (toolset needed) refreshes library_only and ADDS new files as group enrol-ci for you to regroup.
 * OWNS      the baseline file e2e/test-enrol.baseline.json · CALLED BY .github/workflows/ci.yml (step "Every test file is enrolled") · CARD qa/test-library
 * @type: static
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const BASE = path.join(__dirname, 'test-enrol.baseline.json');
const GROUPS = ['enrol-ci', 'enrol-ci-after-fix', 'enrol-pack', 'retire'];

/* the files this guard is about (the library lists the same files; this only narrows to the test-shaped ones) */
const inScope = (f) => /^tests\/[^/]+\.test\.cjs$/.test(f) || /^e2e\/[^/]+\.test\.cjs$/.test(f) || /^e2e\/(guard-[^/]*|[^/]*-guard)\.c?js$/.test(f);
const tracked = () => execFileSync('git', ['ls-files', 'tests', 'e2e'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(inScope);

/* the library's own reader: run it on this checkout, read its levels */
function libraryLevels() {
  const home = [process.env.CB_TOOLSET, path.join(ROOT, '..', 'toolset'), 'C:/dev/toolset'].filter(Boolean).find((d) => fs.existsSync(path.join(d, 'test-library.cjs')));
  if (!home) return null;
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-enrol-'));
  try {
    execFileSync(process.execPath, [path.join(home, 'test-library.cjs')], { cwd: ROOT, env: { ...process.env, CB_WEB_DIR: ROOT, CB_LIBRARY_OUT: out }, stdio: 'ignore', windowsHide: true, maxBuffer: 1 << 28 });
    const rows = JSON.parse(fs.readFileSync(path.join(out, 'TEST-LIBRARY.json'), 'utf8')).rows;
    return Object.fromEntries(rows.filter((r) => r.repo === 'web').map((r) => [r.file, r.level]));
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
}
/* without the toolset: a file named in a workflow is reached (the same text rule the library applies to ci.yml, walks.yml, e2e.yml) */
function workflowReached(files) {
  const dir = path.join(ROOT, '.github', 'workflows');
  const text = ['ci.yml', 'walks.yml', 'e2e.yml'].map((n) => { try { return fs.readFileSync(path.join(dir, n), 'utf8'); } catch { return ''; } }).join('\n');
  return new Set(files.filter((f) => text.includes(path.basename(f))));
}
const baseline = () => { try { return JSON.parse(fs.readFileSync(BASE, 'utf8')); } catch { return { unenrolled: {}, retired: {}, library_only: [] }; } };

const files = tracked();
const levels = libraryLevels();
const wf = workflowReached(files);
/* reached by something that runs on a PR or a pack: a workflow step always; the library's level when we can read it */
const base = baseline();
const libOnly = new Set(base.library_only || []);
const reached = (f) => wf.has(f) || (levels ? !['none', 'manual'].includes(levels[f] || 'none') : libOnly.has(f));

if (process.argv.includes('--write')) {
  if (!levels) { console.error('--write needs the toolset beside (CB_TOOLSET) so the library can be read'); process.exit(2); }
  const un = {};
  for (const f of files) if (!reached(f)) un[f] = base.unenrolled[f] || { group: 'enrol-ci', reason: 'not yet grouped' };
  const lib = files.filter((f) => reached(f) && !wf.has(f)).sort();
  fs.writeFileSync(BASE, JSON.stringify({ about: 'Test files no CI step and no pack reaches (13 Dec 2026). May only SHRINK: enrol a file (ci.yml step or packs.json) and delete its line. unenrolled groups: ' + GROUPS.join(' | ') + '. retired = removed from running on purpose, with the reason. library_only = reached by a pack or a caller but named in no workflow (derived by --write; the CI run without the toolset trusts it).', unenrolled: un, retired: base.retired || {}, library_only: lib }, null, 1) + '\n');
  console.log('baseline written: ' + Object.keys(un).length + ' unenrolled, ' + lib.length + ' library_only');
  process.exit(0);
}

const problems = [];
for (const f of files) {
  const listed = base.unenrolled[f] || (base.retired || {})[f];
  if (!reached(f) && !listed) problems.push('NOT ENROLLED: ' + f + ' (add it to a ci.yml step or packs.json; or give it an e2e/test-enrol.baseline.json line with a reason)');
  if (reached(f) && base.unenrolled[f]) problems.push('NOW ENROLLED, drop its baseline line: ' + f);
}
for (const [f, e] of Object.entries(base.unenrolled)) {
  if (!files.includes(f)) problems.push('baseline names a file that is gone: ' + f);
  if (!GROUPS.includes(e.group) || !e.reason) problems.push('baseline line needs group (' + GROUPS.join('|') + ') and reason: ' + f);
}
for (const [f, why] of Object.entries(base.retired || {})) if (!why) problems.push('retired needs a reason: ' + f);
console.log('test files in scope ' + files.length + ' · unenrolled (baseline) ' + Object.keys(base.unenrolled).length + ' · retired ' + Object.keys(base.retired || {}).length + ' · reader ' + (levels ? 'test library' : 'workflow text + library_only'));
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('ok');
