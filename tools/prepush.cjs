#!/usr/bin/env node
/**
 * tools/prepush.cjs — THE CHEAP CI GATES, RUN BEFORE THE PUSH, IN SECONDS (cispeed, 29 Nov 2026).
 * Most PR re-runs were for checks that fail AFTER a push: seams drift, the PR body, the file-size ratchet, the CB_BUILD bump. Each cost a push and a 10-15 min cycle.
 * OWNS      the list of cheap gates a lane runs before every push, and nothing else: each step is the CI step's own command (never a second implementation).
 * CALLED BY lanes before every push (toolset/briefs/_STD-PREPUSH.md) · the api's tools/prepush.cjs (a delegator: one copy of this logic, run from the web checkout, as the api's CI runs the web readers)
 * FLOW      repo (web | api, from the layout or --repo) ──▶ syntax + LF of the changed files ──▶ seams drift ──▶ file-size ratchet ──▶ readability (changed files) ──▶ CB_BUILD bump (web) ──▶ PR body (--pr N) ──▶ one line each, exit 1 on any red
 * OWNER     cb-platform
 * CARD      qa/readability-guard
 *
 *   node tools/prepush.cjs [--repo web|api] [--root DIR] [--base origin/develop] [--pr N] [--fix]
 *     --pr N   also reads PR #N's body (gh) with the CI pr-checklist reader: run it after the PR is opened or its body edited
 *     --body-file F   the same reader on a DRAFT body in a file, BEFORE `gh pr create` (the commonest red: a body without the §6 numbers); exit 1 = do not open the PR yet
 *     --only W run only the steps whose name contains W (used by e2e/prepush-guard.cjs)
 *     --fix    regenerate docs/SEAMS.md when it has drifted (then re-check), instead of only reporting it
 *   The api: node tools/prepush.cjs  (delegates here from ../chitbridge-web).
 */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const args = process.argv.slice(2);
const flag = (name) => { const at = args.indexOf('--' + name); return at < 0 ? null : args[at + 1]; };
const ROOT = path.resolve(flag('root') || process.cwd());
const webRoot = path.resolve(__dirname, '..');
const REPO = flag('repo') || (fs.existsSync(path.join(ROOT, 'public', 'app')) ? 'web' : 'api');
const BASE = flag('base') || require('./base-ref.cjs').defaultBase();
const prNumber = flag('pr');
const draftBody = flag('body-file');
const fixSeams = args.includes('--fix');
/* CIFIX (29 Nov): a lane's pre-push is PR mode: the generated files and CB_BUILD are warnings here exactly as in a PR's CI (strict only on main and batch/*) */
if (!process.env.CB_GENERATED) process.env.CB_GENERATED = 'regen';
const only = flag('only'); /* a word of a step's name: run just those steps (the unit test uses it) */
const runCommand = (cmd, cmdArgs) => spawnSync(cmd, cmdArgs, { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000 });
const node = (script, scriptArgs) => runCommand(process.execPath, [script].concat(scriptArgs));
const tail = (result, lines) => ((result.stdout || '') + (result.stderr || '')).trim().split('\n').slice(-lines).join('\n');

/** the files this branch changed against the base (added, copied, modified, renamed), committed, edited or new and not yet added */
function changedFiles() {
  const lists = [['diff', '--name-only', '--diff-filter=ACMR', BASE + '...HEAD'], ['diff', '--name-only', '--diff-filter=ACMR', 'HEAD'], ['ls-files', '--others', '--exclude-standard']];
  const all = [].concat(...lists.map((list) => (runCommand('git', list).stdout || '').split('\n'))).filter(Boolean);
  return Array.from(new Set(all));
}

const steps = [];
/** one gate: its name and the function that runs it, returning { ok, note } */
const step = (name, fn) => steps.push({ name, fn });

step('syntax + LF of the changed files', () => {
  const bad = [];
  for (const file of changedFiles()) {
    const abs = path.join(ROOT, file);
    if (!fs.existsSync(abs) || !/\.(js|cjs|mjs|json|yml|yaml|md|html|css|sh)$/.test(file)) continue;
    if (fs.readFileSync(abs, 'utf8').indexOf('\r') >= 0) bad.push(file + ' (CRLF: save with LF)');
    else if (/\.(js|cjs|mjs)$/.test(file) && node('--check', [abs]).status !== 0) bad.push(file + ' (syntax error)');
  }
  return { ok: !bad.length, note: bad.join('; ') };
});

step('seams drift (docs/SEAMS.md; develop regenerates it, a PR never commits it)', () => {
  const seams = path.join(webRoot, 'tools', 'seams.cjs');
  let result = node(seams, ['--check', '--repo', REPO]);
  if (result.status !== 0 && fixSeams) {
    node(seams, ['--write', '--repo', REPO]);
    result = node(seams, ['--check', '--repo', REPO]);
    if (result.status === 0) return { ok: true, note: 'regenerated docs/SEAMS.md to read it: do NOT commit it (TASK-17: generated-guard refuses a PR that carries it; git checkout -- docs/SEAMS.md)' };
  }
  const strict = process.env.CB_GENERATED === 'strict';
  return { ok: result.status === 0 || !strict, note: result.status === 0 ? '' : (strict ? 'docs/SEAMS.md is stale: run with --fix and commit it. ' : 'warn: docs/SEAMS.md is stale; develop regenerates it, do not commit it. ') + tail(result, 3) };
});

step('no derived file in the PR (docs/SEAMS.md, the CB_BUILD stamp; tools/generated-guard.cjs)', () => {
  const guard = path.join(ROOT, 'tools', 'generated-guard.cjs');
  if (!fs.existsSync(guard)) return { ok: true, note: '' };
  const result = node(guard, ['--base', BASE]);
  return { ok: result.status === 0, note: result.status === 0 ? '' : tail(result, 6) };
});

step('file-size ratchet', () => {
  const result = node(path.join(webRoot, 'tools', 'readability', 'filesize.cjs'), ['--root', ROOT, '--against', BASE, '--own']);
  return { ok: result.status === 0, note: result.status === 0 ? '' : tail(result, 6) };
});

step('readability (changed files, ratchet)', () => {
  const result = node(path.join(webRoot, 'tools', 'readability.cjs'), ['--changed', '--base', BASE, '--repo', REPO, '--root', ROOT, '--ratchet', '--md']);
  return { ok: result.status === 0, note: result.status === 0 ? '' : tail(result, 8) };
});

/* --fix: regenerate what CI's develop job would regenerate, so the working tree matches; a PR need not commit them (they only warn), a lane may */
step('generated files (--fix regenerates; a PR only warns)', () => {
  if (REPO === 'web') {
    const mods = path.join(ROOT, 'tools', 'gen-modules-doc.cjs');
    if (!fs.existsSync(mods)) return { ok: true, note: '' };
    const check = node(mods, ['--check']);
    if (check.status !== 0 && fixSeams) { node(mods, []); return { ok: true, note: 'regenerated public/app/MODULES.md (optional to commit)' }; }
    return { ok: true, note: check.status === 0 ? '' : 'warn: public/app/MODULES.md is stale (develop regenerates it); --fix rewrites it here' };
  }
  const tools = ['api-register.cjs', 'api-ratchet.cjs'].map((name) => path.join(ROOT, 'tools', name));
  if (!tools.every((file) => fs.existsSync(file))) return { ok: true, note: '' };
  const stale = node(tools[0], ['--check']).status !== 0;
  if (stale && fixSeams) { node(tools[0], []); node(tools[1], ['--write']); return { ok: true, note: 'regenerated docs/api-register.json, API-REGISTER.md and the ratchet counts (optional to commit)' }; }
  return { ok: true, note: stale ? 'warn: the api register is stale (develop regenerates it); --fix rewrites it here' : '' };
});

if (REPO === 'web') {
  step('CB_BUILD bump (cache-buster after a capability change; a warning in a PR: develop stamps it)', () => {
    const result = node(path.join(ROOT, 'e2e', 'cb-build-guard.cjs'), []);
    return { ok: result.status === 0, note: result.status === 0 ? '' : tail(result, 5) };
  });
}

if (prNumber) {
  step('PR #' + prNumber + ' body carries the §6 numbers (the CI pr-checklist reader)', () => {
    const view = runCommand('gh', ['pr', 'view', prNumber, '--json', 'body,author,baseRefName']);
    if (view.status !== 0) return { ok: false, note: 'gh could not read PR ' + prNumber + ': ' + tail(view, 2) };
    const info = JSON.parse(view.stdout);
    const file = path.join(require('os').tmpdir(), 'prepush-body-' + process.pid + '.md');
    fs.writeFileSync(file, info.body || '');
    const result = node(path.join(webRoot, 'tools', 'pr-checklist.cjs'), ['--body-file', file, '--author', (info.author || {}).login || '', '--base', 'origin/' + info.baseRefName, '--root', ROOT]);
    fs.unlinkSync(file);
    return { ok: result.status === 0, note: result.status === 0 ? '' : tail(result, 8) };
  });
}

if (draftBody) {
  step('draft PR body (' + path.basename(draftBody) + ') carries the §6 numbers (the CI pr-checklist reader)', () => {
    if (!fs.existsSync(draftBody)) return { ok: false, note: 'no such body file: ' + draftBody };
    const result = node(path.join(webRoot, 'tools', 'pr-checklist.cjs'), ['--body-file', path.resolve(draftBody), '--author', '', '--base', BASE, '--root', ROOT]);
    return { ok: result.status === 0, note: result.status === 0 ? '' : tail(result, 8) };
  });
}

let redCount = 0;
for (const item of steps.filter((candidate) => !only || candidate.name.indexOf(only) >= 0)) {
  const started = Date.now();
  let outcome;
  try { outcome = item.fn(); } catch (err) { outcome = { ok: false, note: String((err && err.message) || err) }; }
  if (!outcome.ok) redCount++;
  console.log((outcome.ok ? '  ok   ' : '  FAIL ') + item.name + ' (' + ((Date.now() - started) / 1000).toFixed(1) + 's)' + (outcome.note ? '\n         ' + outcome.note.split('\n').join('\n         ') : ''));
}
console.log(redCount ? '\nprepush: ' + redCount + ' red: fix before the push (each would cost a 10-15 min CI cycle)' : '\nprepush: all cheap gates green. Push.');
process.exit(redCount ? 1 : 0);
