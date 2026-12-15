#!/usr/bin/env node
/* tools/helpers.cjs — the ONE helper register generator (docs PM/PLAN-MODULARISE.md PART C2/T5; critic ruling 14 Dec 2026).
 *
 * OWNS      docs/HELPERS.json of ONE repo: every own-code function that other files call, found by tool (never typed). Shared tier = called from 2 or more OTHER files;
 *           core tier = 10 or more. Figure facts stay in the docs figure registry: a row carries no figure id here, the docs-side measure joins on (repo, file, name).
 * CALLED BY by hand and the docs CMDB measure (reads the three files); api and engines run it from the web checkout the way readability does:
 *           node ../chitbridge-web/tools/helpers.cjs --repo api --root . --write | --check [--base origin/develop]
 *           No CI step is wired yet (a workflow edit is not approved): --check is report-only and exits 0 unless --enforce.
 * FLOW      readability/measure.collect (own code only: adopted and vendored copies out) ──▶ graph/scan.scanJs per file (functions, calls, requires)
 *           ──▶ callers: node repos by the require graph (relative require + destructured name or alias.name), web browser scripts by the page that loads both files
 *           (a global called in B and declared at column 0 in A, same <script> page) ──▶ rows ──▶ docs/HELPERS.json (sorted, no timestamps).
 * OWNER     cb-capability
 * CARD      qa/helper-register
 *
 * Row: { id, name, file, line, owns, callers[], callerCount, tier, tests[], family, status }.  id = HLP-<A|W|E>-<8 hex of sha1 "file#name"> (from content: no minting commit). The id survives a moved file or a rename when the body is unchanged: --write reuses the id of the committed row with the same family (one gone, one new). A caller added or a line moved never changes it.
 *      family = hash of the whitespace-normalised body; status = shared | duplicate-of <key> (the same body in another file: a clone, kept as a row).
 * Tests: reached_by_tests = test files that name the helper (first 5, plus reached_test_count); own_tests = those named after the helper's own module. Neither is ever a caller. spec is NOT a field here: the docs measure joins the spec cards by id. A function used only inside its own file is not a row.
 * --check: compares the generated rows with the committed file. With --base <ref> it reports only functions THIS diff touches (new, or the body hash changed); a body that moved
 *      to a new path with the same hash is a move, not "gone". Never needs a minted id. Pre-existing gaps are printed as a count only.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const measure = require('./readability/measure.cjs');
const scanner = require('./graph/scan.cjs');

const args = process.argv.slice(2);
const opt = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const REPO = opt('--repo', 'web');
const ROOT = path.resolve(opt('--root', '.'));
const BASE = opt('--base', null);
const OUT = path.join(ROOT, 'docs', 'HELPERS.json');
const LETTER = { api: 'A', web: 'W', engines: 'E' }[REPO];
const SHARED_MIN = 2, CORE_MIN = 10;
const hashOf = (s, n) => crypto.createHash('sha1').update(s).digest('hex').slice(0, n);
const readText = (abs) => fs.readFileSync(abs, 'utf8');
/** a file's text, or null when it cannot be read (a listed path that is gone from the checkout): the caller skips it, nothing is guessed */
const readOrNull = (abs) => (fs.existsSync(abs) ? readText(abs) : null);

/** the own-code JS files and what the scanner reads from each: top-level declared functions (column 0), calls, requires */
function readFiles() {
  const out = new Map();
  for (const f of measure.collect(REPO, ROOT).files.filter((x) => /\.(c|m)?js$/.test(x.rel))) out.set(f.rel, fileFacts(f.rel, readText(f.abs)));
  return out;
}
/** what the scanner reads from one file's text: its own functions (with a body hash), calls, requires and the OWNS line */
function fileFacts(rel, source) {
  const sc = scanner.scanJs(source, { baseLine: 1 });
  const wrapped = REPO === 'engines' && /^\(function\s*\(/m.test(source); /* a UMD / IIFE module (the engines files): its own functions sit two spaces in */
  const top = sc.functions.filter((fn) => fn.kind === 'function' && startsLine(source, fn.declAt, wrapped ? 2 : 0));
  const defs = new Map(top.map((fn) => [fn.name, { name: fn.name, line: fn.line, family: hashOf(source.slice(fn.declAt, fn.end).replace(/\s+/g, ' '), 10) }]));
  return { rel, src: source, defs, calls: sc.calls, requires: sc.requires, exports: new Set(sc.exports), header: ownsLine(source) };
}
/** the declaration starts its line after at most `indent` spaces (and an optional async) */
const startsLine = (source, at, indent) => { const lineStart = source.lastIndexOf('\n', at - 1) + 1; return /^ *$/.test(source.slice(lineStart, at)) && at - lineStart <= indent; };
const ownsLine = (source) => ((/OWNS\s+([^\n]*)/.exec(source.slice(0, 4000)) || [])[1] || '').replace(/\s+/g, ' ').trim().slice(0, 140) || null;

/** the file a relative require points at, among the own-code files */
function resolveRequire(files, fromRel, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  const hit = [base, base + '.js', base + '.cjs', base + '/index.js'].find((c) => files.has(c)) || null;
  const door = hit && /^module\.exports\s*=\s*require\(['"](\.[^'"]+)['"]\)\s*;?\s*$/m.exec(files.get(hit).src); /* an index.js that only re-exports: the callers belong to the file behind it */
  return door ? resolveRequire(files, hit, door[1]) || hit : hit;
}

/** the calls one file makes into the file it requires: by destructured name (renames followed) or by alias.name */
function creditRequire(f, rq, target, rel, credit) {
  if (rq.inline) return credit(target, rq.inline, rel); /* require('./x').name( : the member is named right there */
  const local = new Map((rq.names || []).map((n) => [n.local, n.exported]));
  for (const c of f.calls) {
    if (c.holder == null && local.has(c.name)) credit(target, local.get(c.name), rel);
    else if (rq.alias && c.holder === rq.alias) credit(target, c.name, rel);
  }
}

/** "a, b: c" from a destructuring pattern → [{ exported: 'a', local: 'a' }, { exported: 'b', local: 'c' }] */
function destructuredNames(list) {
  return list.split(',').map((p) => p.trim().split(':').map((s) => s.trim())).filter((p) => p[0]).map((p) => ({ exported: p[0], local: p[1] || p[0] }));
}

/** the requires the scanner does not list because they sit inside a function: `require('./x').name(`, `const { a, b: c } = require('./x')` and `const X = require('./x')` anywhere in the text (RECOUNTED 14 Dec: sumMinor had 32 caller files, the list said 26) */
function inlineRequires(source) {
  const found = [];
  for (const m of source.matchAll(/require\(['"](\.[^'"]+)['"]\)\.([A-Za-z_$][\w$]*)/g)) found.push({ spec: m[1], inline: m[2] });
  for (const m of source.matchAll(/(?:const|let|var)\s*\{([^}]*)\}\s*=\s*require\(['"](\.[^'"]+)['"]\)/g)) {
    found.push({ spec: m[2], names: destructuredNames(m[1]) });
  }
  for (const m of source.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*require\(['"](\.[^'"]+)['"]\)/g)) found.push({ spec: m[2], alias: m[1] });
  return found;
}

/** callers by the require graph: every relative require that lands on another own-code file credits its calls */
function requireCallers(files, credit) {
  for (const [rel, f] of files) {
    for (const rq of f.requires.concat(inlineRequires(f.src))) {
      const target = resolveRequire(files, rel, rq.spec || '');
      if (target && target !== rel) creditRequire(f, rq, target, rel, credit);
    }
  }
}

/** the repo-relative scripts each public page loads, in order: one list per page */
function pageScripts(files) {
  const pubDir = path.join(ROOT, 'public');
  if (!fs.existsSync(pubDir)) return [];
  return fs.readdirSync(pubDir).filter((n) => /\.html$/.test(n)).sort()
    .map((page) => scanner.scanHtml(readText(path.join(pubDir, page))).scripts.map((s) => 'public/' + String(s.src || '').split('?')[0].replace(/^\/+/, '')).filter((r) => files.has(r)));
}

/** browser scripts share one global scope per page: B calls a global that A declares, both loaded by the same page */
function pageCallers(files, credit) {
  const seen = new Set();
  for (const [a, b] of pageScripts(files).flatMap((list) => list.flatMap((x) => list.map((y) => [x, y])))) {
    if (a === b || seen.has(a + '>' + b)) continue;
    seen.add(a + '>' + b);
    const declaredInA = files.get(a).defs, declaredInB = files.get(b).defs;
    for (const c of files.get(b).calls) if (c.holder == null && declaredInA.has(c.name) && !declaredInB.has(c.name)) credit(a, c.name, b);
  }
}

/** engines only: api and web adopt released engine files (header "ADOPTED from chitbridge-engines vX · money ·"). Their callers of an engines function are listed as "<repo>:<file>".
 *  --adopted-by api=<root>,web=<root>. The adopted copy is the engines file: a require of it, by destructured name or alias, calls the engines function of the same name. */
function adoptedCallers(credit) {
  for (const spec of String(opt('--adopted-by', '')).split(',').filter(Boolean)) {
    const [repo, root] = spec.split('=');
    const { files, engineOf } = adoptingRepoFiles(root);
    requireCallers(files, (target, name, from) => { if (engineOf.has(target) && !engineOf.has(from)) credit(engineOf.get(target), name, repo + ':' + from); });
  }
}

/** every JS file of an api or web checkout (tests and vendored folders out) plus which of them are adopted engine files: adopted path → engines src path */
function adoptingRepoFiles(root) {
  const files = new Map(), engineOf = new Map();
  const listed = (spawnSync('git', ['-C', root, 'ls-files', '*.js', '*.cjs'], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 28 }).stdout || '').split('\n').filter(Boolean);
  for (const rel of listed.filter((r) => !/(^|\/)(node_modules|tests?|e2e|fixtures?|vendor)\//.test(r))) {
    const source = readOrNull(path.join(root, rel));
    if (source == null) continue;
    const adopted = /ADOPTED from chitbridge-engines v[\d.]+ · ([\w-]+) ·/.exec(source.slice(0, 400));
    if (adopted) engineOf.set(rel, 'src/' + adopted[1] + '.js');
    files.set(rel, fileFacts(rel, source));
  }
  return { files, engineOf };
}

/** identifier sets of every test file, so "which tests name this helper" is one lookup (never a caller) */
function testNames() {
  const out = [];
  for (const d of ['tests', 'e2e']) {
    const dir = path.join(ROOT, d);
    if (!fs.existsSync(dir)) continue;
    for (const n of fs.readdirSync(dir).sort()) if (/\.(c|m)?js$/.test(n)) out.push({ rel: d + '/' + n, ids: new Set(readText(path.join(dir, n)).match(/[A-Za-z_$][\w$]*/g) || []) });
  }
  return out;
}

/** a test is the helper's OWN when it is named after the helper's module (lib/books-money-ops.js ← tests/books-money-ops.test.js): reached_by_tests says it names the helper, own_tests says it is about its file */
const ownsTest = (rel, testRel) => path.posix.basename(testRel).replace(/\.(test|spec)?\.?(c|m)?js$/, '').includes(path.posix.basename(rel).replace(/\.(c|m)?js$/, ''));

/** one register row for a function that has `from` callers (files, as "file" or "repo:file") */
function rowFor(rel, f, d, from, tests) {
  const named = tests.filter((x) => x.ids.has(d.name)).map((x) => x.rel);
  const repos = [...new Set(from.map((x) => (x.includes(':') ? x.split(':')[0] : REPO)))].sort();
  return { id: 'HLP-' + LETTER + '-' + hashOf(rel + '#' + d.name, 8), name: d.name, file: rel, line: d.line, owns: f.header, callers: from, callerCount: from.length, caller_repos: repos,
    tier: from.length >= CORE_MIN ? 'core' : 'shared', reached_by_tests: named.slice(0, 5), reached_test_count: named.length, own_tests: named.filter((x) => ownsTest(rel, x)), family: d.family, status: 'shared' };
}

/** a row whose function moved or was renamed with the same body keeps the committed id (the spec cards point at it): one committed row gone, one new row, same family */
function keepIdsOfMoves(rows) {
  const committed = readOrNull(OUT);
  if (committed == null) return;
  const key = (r) => r.file + '#' + r.name, old = JSON.parse(committed).helpers, nowKeys = new Set(rows.map(key)), oldKeys = new Set(old.map(key));
  const gone = old.filter((r) => !nowKeys.has(key(r))), fresh = rows.filter((r) => !oldKeys.has(key(r)));
  for (const g of gone) {
    const sameGone = gone.filter((x) => x.family === g.family), sameNew = fresh.filter((x) => x.family === g.family);
    if (sameGone.length === 1 && sameNew.length === 1) sameNew[0].id = g.id;
  }
}

/** the same body in a second file is a clone: the first file (sorted) is the keeper, the others say duplicate-of it. Rows stay. */
function markClones(rows) {
  const keeper = new Map();
  for (const r of rows) {
    const key = r.file + '#' + r.name;
    if (!keeper.has(r.family)) keeper.set(r.family, key);
    else if (keeper.get(r.family) !== key) r.status = 'duplicate-of ' + keeper.get(r.family);
  }
}

/** the whole register of this repo: rows sorted by file and name, clones marked, counts on top (the content of docs/HELPERS.json) */
function build() {
  const files = readFiles(), callers = new Map(); /* "<file>#<name>" → the files that call it */
  const credit = (target, name, from) => { const k = target + '#' + name; if (!callers.has(k)) callers.set(k, new Set()); callers.get(k).add(from); };
  requireCallers(files, credit); pageCallers(files, credit); if (REPO === 'engines') adoptedCallers(credit);
  const tests = testNames(), rows = [];
  for (const [rel, f] of files) {
    for (const d of f.defs.values()) {
      const from = [...(callers.get(rel + '#' + d.name) || [])].filter((x) => x !== rel).sort();
      if (from.length >= SHARED_MIN) rows.push(rowFor(rel, f, d, from, tests));
    }
  }
  rows.sort((a, b) => (a.file + '#' + a.name).localeCompare(b.file + '#' + b.name));
  keepIdsOfMoves(rows);
  markClones(rows);
  return { _what: 'GENERATED by tools/helpers.cjs --write (web repo); do not edit. Shared tier: functions called from ' + SHARED_MIN + '+ other files; core: ' + CORE_MIN + '+. Rule in the tool header.',
    repo: REPO, counts: { helpers: rows.length, core: rows.filter((r) => r.tier === 'core').length, duplicates: rows.filter((r) => r.status !== 'shared').length, files_scanned: files.size }, helpers: rows };
}

/** the stdout of one git call in the repo, or null when git refuses (an unknown ref, a file missing at the base) */
function gitOut(gitArgs) { const r = spawnSync('git', ['-C', ROOT, ...gitArgs], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 28 }); return r.status === 0 ? r.stdout : null; }
/** body hashes of one file's functions at the base ref (null when the file did not exist there) */
function baseFamilies(rel) { const t = gitOut(['show', BASE + ':' + rel]); return t == null ? null : new Map([...fileFacts(rel, t).defs].map(([n, d]) => [n, d.family])); }

/** the committed rows against the generated ones: new, gone, and moved (a gone row whose body hash reappears under a new path) */
function staleRows(old, now) {
  const key = (r) => r.file + '#' + r.name, committedKeys = new Set(old.helpers.map(key)), nowKeys = new Set(now.helpers.map(key));
  const missing = now.helpers.filter((r) => !committedKeys.has(key(r))), gone = old.helpers.filter((r) => !nowKeys.has(key(r)));
  const moved = gone.filter((g) => missing.some((m) => m.family === g.family));
  return { missing: missing.filter((m) => !gone.some((g) => g.family === m.family)), gone: gone.filter((g) => !moved.includes(g)), moved };
}

/** only what THIS diff touches: a new function, or one whose body hash differs from the base (a reformat or an untouched file is never flagged) */
function touchedByDiff(stale) {
  const changed = new Set((gitOut(['diff', '--name-only', BASE + '...HEAD']) || '').split('\n').filter(Boolean));
  const touched = (r) => { if (!changed.has(r.file)) return false; const before = baseFamilies(r.file); return !before || before.get(r.name) !== r.family; };
  return { missing: stale.missing.filter(touched), gone: stale.gone.filter((r) => changed.has(r.file)) };
}

/** --check: print the drift (report-only), return how many rows are open for this diff, or for the whole repo without --base */
function check(now) {
  const committed = readOrNull(OUT), old = committed == null ? { helpers: [] } : JSON.parse(committed); /* no file yet: every row is new */
  const stale = staleRows(old, now), scope = BASE ? touchedByDiff(stale) : null, shown = scope || stale;
  console.log('helpers ' + REPO + ': ' + now.counts.helpers + ' rows (' + now.counts.core + ' core, ' + now.counts.duplicates + ' clones) · committed ' + old.helpers.length + ' · stale: ' + stale.missing.length + ' new, ' + stale.gone.length + ' gone, ' + stale.moved.length + ' moved'
    + (scope ? ' · this diff touches: ' + scope.missing.length + ' new, ' + scope.gone.length + ' gone' : ''));
  for (const r of shown.missing.slice(0, 20)) console.log('  no row: ' + r.file + '#' + r.name + ' (' + r.callerCount + ' callers)');
  for (const r of shown.gone.slice(0, 20)) console.log('  row for a function that is gone or no longer shared: ' + r.file + '#' + r.name);
  return shown.missing.length + shown.gone.length;
}

if (require.main === module) {
  const now = build();
  if (args.includes('--write')) { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(now, null, 1) + '\n'); console.log('wrote ' + path.relative(ROOT, OUT) + ': ' + now.counts.helpers + ' helpers'); }
  else if (args.includes('--check')) { const open = check(now); process.exit(open && args.includes('--enforce') ? 1 : 0); }
  else console.log(JSON.stringify(now.counts));
}
module.exports = { build, fileFacts, resolveRequire };
