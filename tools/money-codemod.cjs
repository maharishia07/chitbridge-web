#!/usr/bin/env node
/**
 * tools/money-codemod.cjs — the money-standard codemod: lists (default) or rewrites the few sites where plain minor-unit arithmetic becomes ONE money-helper call
 * OWNER     cb-maintainability
 * OWNS      the command line, the file walk, the site list and its numbers, the write mode and the self-test; the shapes and refusal rules live in tools/money-codemod-match.cjs
 * FLOW      files (the web guard's file list and copy test) ──▶ matcher ──▶ site list (REWRITE with exact before and after, REFUSE with a reason) ──▶ numbers ──▶ (--write) edits, only when every helper used is exported
 * CARD      qa/guards
 * CALLED BY by hand (web: node tools/money-codemod.cjs --repo web; api: node ../chitbridge-web/tools/money-codemod.cjs --repo api --root .), tests/money-codemod.test.cjs and the CI step of the web check job
 *
 * Spec: docs/critique/MONEY-STD-SWAP-PLAN.md (cb-critic, 13 Dec 2026, verdict CHANGE) sections 1 and 4. NO product file is rewritten by the lane that built this: the write mode is proven on a temp tree by the
 * self-test and refuses while the target helper is missing from the repo's money module.
 *
 *   node tools/money-codemod.cjs --repo web|api [--root DIR] [--refusals] [--json] [--only A1,A2,A3] [--write]
 *   node tools/money-codemod.cjs --self-test
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const guard = require('../e2e/guard-browser-sum.cjs');
const { planFile, parseChunk, HELPER_NAMES } = require('./money-codemod-match.cjs');
const { FIXTURES } = require('./money-codemod-fixtures.cjs');

const REPOS = { web: { subs: ['public'], money: 'public/engine/money.js', marker: 'EXPORTS' }, api: { subs: ['lib', 'routes', 'middleware', 'src'], money: 'lib/books-money-ops.js', marker: 'module.exports' } };
const CIRCLE = /(^|\/)(cap-)?(books?|bank|bas|ledger|recon|party|parties|crm|collections?|payables?|finance|gst|period|voucher|journal|daybook|dues|cheque)[-_.a-z]*$/i; // toolset/coverage/circle.json file_regex

// ---- the helper must exist ----------------------------------------------------------------------------------------------------------------------------
/** which of the four helpers the repo's money module exports now (api lib/books-money-ops.js, web public/engine/money.js) */
function helpersPresent(repo, root) {
  const file = path.join(root, REPOS[repo].money);
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const exported = text.slice(Math.max(0, text.lastIndexOf(REPOS[repo].marker)));
  const present = {};
  HELPER_NAMES.forEach((name) => { present[name] = new RegExp('\\b' + name + '\\b').test(exported); });
  return present;
}
const isChosen = (site, only) => site.status === 'REWRITE' && (!only || only.includes(site.shape));
/** the helpers a chosen rewrite needs that the money module does not export yet */
function missingFor(sites, present, only) {
  return [...new Set(sites.filter((site) => isChosen(site, only) && !present[site.helper]).map((site) => site.helper))];
}

// ---- the whole tree and the numbers --------------------------------------------------------------------------------------------------------------------
/** plan every file under the repo's folders that mentions _minor */
function planTree(root, repo) {
  const sites = [], perFile = new Map(); let errors = 0;
  guard.files(root, REPOS[repo].subs).forEach((relPath) => {
    const source = fs.readFileSync(path.join(root, relPath), 'utf8');
    if (!/_minor/i.test(source)) return;
    const plan = planFile(relPath, source, repo);
    errors += plan.errors; perFile.set(relPath, plan);
    plan.sites.forEach((site) => sites.push(site));
  });
  return { sites, perFile, errors };
}
/** the guard's bare-money hits of a script text */
function bareHits(code) {
  const result = guard.scanJs(code);
  return result.hits ? result.hits.filter((hit) => hit.cls === 'M' && hit.std === 'STD-FIX').length : 0;
}
const emptySummary = () => ({ rewrite: 0, refuse: 0, refuse_in_never_touch_files: 0, would_rewrite_with_a_currency: 0, by_shape: {}, refused_by_reason: {}, circle: { rewrite: 0, refuse: 0 }, rewrite_files: new Set(), rewrite_ready: 0 });
/** count one site into the summary */
function tally(summary, site, present) {
  if (site.status === 'REFUSE' && /^file:/.test(site.reason)) { summary.refuse_in_never_touch_files++; return; }
  const bucket = site.status === 'REWRITE' ? 'rewrite' : 'refuse';
  summary[bucket]++;
  if (CIRCLE.test(site.file)) summary.circle[bucket]++;
  const shape = summary.by_shape[site.shape] || (summary.by_shape[site.shape] = { rewrite: 0, refuse: 0 });
  shape[bucket]++;
  if (bucket === 'rewrite') {
    summary.rewrite_files.add(site.file);
    if (present[site.helper]) summary.rewrite_ready++;
    return;
  }
  summary.refused_by_reason[site.reason] = (summary.refused_by_reason[site.reason] || 0) + 1;
  if (/^no currency/.test(site.reason)) summary.would_rewrite_with_a_currency++;
}
/** the numbers of a plan: rewrite and refuse counts by shape, by reason and inside the circle, and which helpers are still missing */
function summarize(plan, present, only) {
  const summary = emptySummary();
  plan.sites.filter((site) => !only || only.includes(site.shape) || site.status === 'REFUSE').forEach((site) => tally(summary, site, present));
  return Object.assign(summary, { rewrite_files: summary.rewrite_files.size, helper_missing: missingFor(plan.sites, present, only) });
}

// ---- writing -------------------------------------------------------------------------------------------------------------------------------------------
/** an edit that makes the names importable: widen the existing destructure, or add a line after the last top-level require */
function importEdit(source, info, names) {
  if (info.braces) {
    const open = source.indexOf('{', info.braces.index), close = source.indexOf('}', open);
    return { start: open + 1, end: close, text: ' ' + info.names.concat(names).join(', ') + ' ' };
  }
  const lines = source.split('\n');
  const lastRequire = lines.reduce((found, line, index) => (/^(?:const|let|var)\s[^\n]*\brequire\(/.test(line) ? index + 1 : found), 0);
  const strictLine = lines.findIndex((line) => /^['"]use strict['"];?/.test(line)) + 1;
  const after = lastRequire || strictLine;
  const offset = lines.slice(0, after).reduce((total, line) => total + line.length + 1, 0);
  return { start: offset, end: offset, text: 'const { ' + names.join(', ') + " } = require('" + info.door + "');\n" };
}
/** the file text after its rewrites and the import it needs, or a problem when the result does not parse */
function applyPlan(relPath, source, plan, only) {
  const chosen = plan.sites.filter((site) => isChosen(site, only));
  const edits = chosen.map((site) => ({ start: site.start, end: site.end, text: site.after }));
  const needed = [...new Set(chosen.filter((site) => site.imports).map((site) => site.imports))];
  if (needed.length) edits.push(importEdit(source, plan.info, needed));
  let text = source;
  edits.sort((first, second) => second.start - first.start).forEach((edit) => { text = text.slice(0, edit.start) + edit.text + text.slice(edit.end); });
  const broken = edits.length > 0 && !/\.html$/.test(relPath) && parseChunk(text).error;
  return { text, edits: edits.length, problem: broken ? 'the rewritten file does not parse' : null };
}
/** write every chosen rewrite; { written: lines, drop: how many guard bare-money hits went } */
function writeTree(root, plan, only) {
  const written = []; let drop = 0;
  plan.perFile.forEach((filePlan, relPath) => {
    if (!filePlan.sites.some((site) => isChosen(site, only))) return;
    const full = path.join(root, relPath), source = fs.readFileSync(full, 'utf8'), result = applyPlan(relPath, source, filePlan, only);
    if (result.problem) { written.push(relPath + ': skipped, ' + result.problem); return; }
    drop += bareHits(source) - bareHits(result.text);
    fs.writeFileSync(full, result.text);
    written.push(relPath + ': ' + result.edits + ' edit(s)');
  });
  return { written, drop };
}

// ---- self-test: the hostile fixtures, then a write on a temp tree --------------------------------------------------------------------------------------
/** what a fixture that must be rewritten got, or null when it got exactly the wanted text */
function rewriteVerdict(fixture, sites, rewrites) {
  const same = rewrites.length === fixture.after.length && fixture.after.every((text, index) => rewrites[index].after === text);
  const got = sites.map((site) => (site.status === 'REWRITE' ? site.after : 'REFUSE ' + site.reason));
  return same ? null : 'wanted rewrite ' + JSON.stringify(fixture.after) + ', got ' + JSON.stringify(got);
}
/** what a fixture that must be refused got, or null when it was refused for every wanted reason and nothing was rewritten */
function refusalVerdict(fixture, sites, rewrites) {
  if (rewrites.length) return 'must not rewrite, but gave ' + rewrites.map((site) => site.after).join(' | ');
  if (fixture.none) return sites.length ? 'wanted no site at all, got ' + sites.map((site) => site.reason).join(' | ') : null;
  const reasons = sites.map((site) => site.reason);
  return fixture.refuse.every((wanted) => reasons.some((reason) => reason.includes(wanted))) ? null : 'wanted a refusal containing ' + JSON.stringify(fixture.refuse) + ', got ' + JSON.stringify(reasons);
}
/** one fixture: the sites the matcher gives for its code, compared with what it must give */
function checkFixture(fixture) {
  const repo = fixture.repo || 'api', relPath = fixture.file || (repo === 'web' ? 'public/app/cap-x.js' : 'lib/books-x.js');
  const sites = planFile(relPath, fixture.code, repo).sites, rewrites = sites.filter((site) => site.status === 'REWRITE');
  return fixture.after ? rewriteVerdict(fixture, sites, rewrites) : refusalVerdict(fixture, sites, rewrites);
}
const TREE_DOOR = "'use strict';\nmodule.exports = { sumMinor, diffMinor, addMinor };\n";
const TREE_FILE = "'use strict';\nconst fs = require('fs');\nfunction open(rows, currency) {\n  const total = rows.reduce((t, r) => t + r.amount_minor, 0);\n  const left = rows[0].paid_minor >= rows[0].owed_minor;\n  return [total, left];\n}\nmodule.exports = { open };\n";
/** what the write mode must do on a temp tree: lists the missing helper, writes with --only, imports once, keeps the file parsing, falls by 2 guard hits, and is idempotent */
function treeFailures(tmp) {
  const failures = [], file = path.join(tmp, 'lib', 'books-x.js');
  fs.mkdirSync(path.join(tmp, 'lib'));
  fs.writeFileSync(path.join(tmp, 'lib', 'books-money-ops.js'), TREE_DOOR);
  fs.writeFileSync(file, TREE_FILE);
  const plan = planTree(tmp, 'api'), missing = missingFor(plan.sites, helpersPresent('api', tmp), null);
  if (missing.join() !== 'compareMinor') failures.push('tree: the missing helper must be compareMinor, got ' + missing.join());
  const done = writeTree(tmp, plan, ['A1']), text = fs.readFileSync(file, 'utf8');
  const keepsCompare = text.includes('rows[0].paid_minor >= rows[0].owed_minor');
  if (!text.includes("const { sumMinor } = require('./books-money-ops');") || !text.includes('sumMinor(rows, currency, (r) => r.amount_minor)') || !keepsCompare) failures.push('tree: --only A1 must add one import and rewrite only the sum:\n' + text);
  if (done.drop !== 2) failures.push('tree: the guard bare-money count must fall by 2 (ARITH and REDUCE of one reduce), fell by ' + done.drop);
  if (planTree(tmp, 'api').sites.some((site) => site.status === 'REWRITE' && site.shape === 'A1')) failures.push('tree: a second run must find no A1 site (idempotent)');
  return failures;
}
/** run every fixture and the temp-tree write; print and exit 1 on any failure */
function selfTest() {
  const failures = [];
  FIXTURES.forEach((fixture) => { const problem = checkFixture(fixture); if (problem) failures.push(fixture.name + ': ' + problem); });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'money-codemod-'));
  try { failures.push(...treeFailures(tmp)); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  if (failures.length) { console.log('money-codemod self-test FAILED:\n  ' + failures.join('\n  ')); process.exit(1); }
  console.log('money-codemod self-test: ' + FIXTURES.length + ' fixtures (every hostile one refused, every plain one rewritten exactly), temp-tree write refuses a missing helper, keeps the file parsing, is idempotent and drops the guard count');
}

// ---- command line --------------------------------------------------------------------------------------------------------------------------------------
/** print the sites: a rewrite with its exact before and after, a refusal only with --refusals */
function printSites(sites, withRefusals) {
  sites.forEach((site) => {
    if (site.status === 'REFUSE' && !withRefusals) return;
    const where = site.file + ':' + site.line + '  ' + site.shape + '  ' + site.status;
    if (site.status === 'REFUSE') console.log(where + '  (' + site.reason + ')  ' + site.before);
    else console.log(where + '  cur=' + site.currency + (site.imports ? '  needs import ' + site.imports : '') + '\n    before  ' + site.before + '\n    after   ' + site.after);
  });
}
/** --write: refuse while a helper is missing, else write and say what the guard count should do */
function runWrite(root, plan, summary, only) {
  if (summary.helper_missing.length) {
    console.log('refused: the money module of this repo lacks ' + summary.helper_missing.join(', ') + '; nothing written (use --only to leave those shapes out)');
    return 1;
  }
  const done = writeTree(root, plan, only);
  console.log(done.written.join('\n') + '\nguard bare-money hits removed: ' + done.drop);
  return 0;
}
/** the command line: parse the options, plan, then write or print; returns the exit code */
function main(argv) {
  const option = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
  const repo = option('--repo'), root = path.resolve(option('--root') || path.join(__dirname, '..')), only = option('--only') ? option('--only').split(',') : null;
  if (!REPOS[repo]) { console.log('usage: node tools/money-codemod.cjs --repo web|api [--root DIR] [--refusals] [--json] [--only A1,A2,A3] [--write]  |  --self-test'); return 2; }
  const plan = planTree(root, repo), present = helpersPresent(repo, root), summary = summarize(plan, present, only);
  if (argv.includes('--write')) return runWrite(root, plan, summary, only);
  const sites = plan.sites.map((site) => Object.assign({}, site, { start: undefined, end: undefined }));
  if (argv.includes('--json')) console.log(JSON.stringify({ repo, summary, helpers: present, parse_errors: plan.errors, sites }));
  else { printSites(plan.sites, argv.includes('--refusals')); console.log(JSON.stringify({ repo, helpers: present, parse_errors: plan.errors, summary })); }
  return 0;
}
if (require.main === module) {
  if (process.argv.includes('--self-test')) selfTest(); else process.exitCode = main(process.argv.slice(2));
}
module.exports = { planFile, planTree, summarize, helpersPresent, selfTest };
