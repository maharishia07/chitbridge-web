#!/usr/bin/env node
'use strict';
/**
 * e2e/engines-pins-agree.cjs — THE WEB AND THE API RUN THE SAME ENGINES (T1-TAX, 2026-10-14).
 *
 * adopt.cjs --check proves each platform's copies are exactly the release IT pins — not that the two platforms pin the same
 * release. They drifted: web's packs sat at v1.42 while the api moved to v1.45 (4260 fx_gain_loss and pack.fx missing on the web,
 * so Country Lab drew another chart than the server books to), and the till's day count (rollup 1.5) still counted a despatch note
 * as a bill the api (rollup 1.32) does not. This check reads the two engines.lock.json files: every engine BOTH pin must be at
 * the same version.
 *
 *   node e2e/engines-pins-agree.cjs          exit 1 on any pair that differs, or when the api is not beside this repo
 *
 * ⭐ GLOBALS COVERAGE (1 Dec 2026): every file this repo vendors to the till (public/engine/*.js, written by adopt.cjs) must have a row in the
 * api's tests/till-vendor.test.js GLOBALS table, or the api's develop goes red the moment web adopts it (engines 1.111.1 bank-recon-match.js,
 * fixed by api #1603; web's till-copies job judges the till at a PINNED api commit so it never saw it). Source of truth: the api's DEVELOP tip
 * (CB_API_REPO: ci.yml, via tools/twin-ref.sh, checks out the api twin branch, else the PR's base = develop) - the till pin is old and api main
 * lags behind the twin PR that adds the row, so only develop (where the twin lands first) tells the truth. Red = merge the api twin first.
 *   node e2e/engines-pins-agree.cjs --self-test     the check bites on a fixture with an unknown file (no api needed)
 *
 * ⚠️ The api must be checked out beside this repo (../chitbridge-api, or CB_API_REPO). Missing = FAIL — a check that quietly
 * skips is how the drift came back. Web CI checks it out (ci.yml), the way walks.yml does.
 */
const fs = require('fs'), path = require('path');

/* ⭐ the ONE known difference, by name, with why. The check fails when a pair differs and is not here, AND when a pair listed here
   agrees again (a stale exception hides the next drift). Move the api in its own round, then delete the line. */
const KNOWN = {}; /* screen: web and api both pin 1.110.0 since batch 1129 (red1129), the exception is gone */

/** the file names the api's GLOBALS table knows: the quoted 'x.js': keys between "const GLOBALS = {" and its closing "};" (comments stripped first) */
const globalsKnown = (testSrc) => {
  const at = testSrc.indexOf('const GLOBALS = {');
  if (at < 0) return null;
  const body = testSrc.slice(at, testSrc.indexOf('};', at)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return [...body.matchAll(/'([a-z0-9._-]+\.js)'\s*:/g)].map((m) => m[1]);
};
/** the vendored till engines that the api's GLOBALS table has no row for */
const globalsMissing = (files, known) => files.filter((n) => known.indexOf(n) < 0);
/** the failure sentence: the file and the api twin PR it needs */
const globalsSentence = (missing) => missing.map((n) => 'public/engine/' + n + ' is vendored to the till but the api tests/till-vendor.test.js GLOBALS has no row for it - '
  + 'open the api twin PR that adds \'' + n + '\': \'<Global>\' and merge it to api develop FIRST (its develop goes red otherwise)').join('; ');
if (process.argv.includes('--self-test')) {
  const fixture = "const GLOBALS = { 'money.js': 'CBMoney', /* 'ghost.js': 'X', */ 'qr.js': null };";
  const known = globalsKnown(fixture);
  const miss = globalsMissing(['money.js', 'qr.js', 'bank-recon-match.js', 'ghost.js'], known);
  const good = miss.join() === 'bank-recon-match.js,ghost.js' && /bank-recon-match\.js is vendored/.test(globalsSentence(miss)) && globalsKnown('no table') === null;
  console.log(good ? 'self-test ok: an unknown vendored engine file is named, a commented-out row does not count' : 'self-test FAILED: ' + miss.join());
  process.exit(good ? 0 : 1);
}

const WEB = path.join(__dirname, '..');
const API = process.env.CB_API_REPO || path.join(WEB, '..', 'chitbridge-api');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const pinsOf = (repo) => (JSON.parse(fs.readFileSync(path.join(repo, 'engines.lock.json'), 'utf8')).pins || {});

if (!fs.existsSync(path.join(API, 'engines.lock.json'))) {
  console.log('  XX  chitbridge-api is not beside this repo (' + API + ') — clone maharishia07/chitbridge-api there, or set CB_API_REPO');
  process.exit(1);
}
const web = pinsOf(WEB), api = pinsOf(API);
const both = Object.keys(web).filter((n) => Object.prototype.hasOwnProperty.call(api, n)).sort();
ok(both.length > 0, both.length + ' engines pinned by both the web and the api');
const differ = both.filter((n) => web[n] !== api[n]);
const unknown = differ.filter((n) => !KNOWN[n]);
ok(!unknown.length, 'every engine both pin is at the same version' + (unknown.length ? ' — differ: ' + unknown.map((n) => n + ' web ' + web[n] + ' · api ' + api[n]).join(', ')
  + ' (move the behind side: change its pin, then node ../chitbridge-engines/tools/adopt.cjs <repo>)' : ''));
const stale = Object.keys(KNOWN).filter((n) => differ.indexOf(n) < 0);
ok(!stale.length, 'every named exception still differs' + (stale.length ? ' — agree again, delete from KNOWN: ' + stale.join(', ') : ''));
differ.filter((n) => KNOWN[n]).forEach((n) => console.log('  --  ' + n + ': web ' + web[n] + ' · api ' + api[n] + ' — ' + KNOWN[n]));
/* the tax half, by name: the country packs and the registry are what Country Lab and the books must read alike */
const TAX = ['reg-in', 'reg-au', 'reg-ae', 'regulation', 'tax-packs', 'tax-slab', 'tax'];
ok(TAX.every((n) => web[n] && web[n] === api[n]), 'the tax bundle (' + TAX.join(' · ') + ') is pinned by both, at one version each');
/* GLOBALS coverage: the api tests/till-vendor.test.js (from its develop or the twin branch) against what this repo vendors to the till */
const gSrcFile = path.join(API, 'tests', 'till-vendor.test.js');
const gKnown = fs.existsSync(gSrcFile) ? globalsKnown(fs.readFileSync(gSrcFile, 'utf8')) : null;
ok(!!gKnown && gKnown.length > 9, 'the api GLOBALS table was read from ' + gSrcFile + (gKnown ? ' (' + gKnown.length + ' rows)' : ' - NOT FOUND, so no vendored file can be judged'));
if (gKnown) {
  const lock = JSON.parse(fs.readFileSync(path.join(WEB, 'engines.lock.json'), 'utf8'));
  const targets = [].concat(...Object.values(lock.adopt || {}), Object.keys(lock.bundles || {}));
  const vendored = new Set(fs.readdirSync(path.join(WEB, 'public', 'engine')).filter((n) => n.endsWith('.js')));
  targets.filter((t) => /^public\/engine\/[^/]+\.js$/.test(t)).forEach((t) => vendored.add(path.basename(t)));
  const missing = globalsMissing([...vendored].sort(), gKnown);
  ok(!missing.length, 'every engine file vendored to the till has a GLOBALS row in the api' + (missing.length ? ' - ' + globalsSentence(missing) : ' (' + vendored.size + ' files)'));
}
console.log(pass + ' ok · ' + fail + ' failed');
process.exit(fail ? 1 : 0);
