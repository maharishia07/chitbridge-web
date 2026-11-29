'use strict';
/**
 * tests/patterns-guard.test.cjs (web) — the four root-cause patterns of the AU R8 walk have ONE enforcer each (Athi 29 Nov 2026: the pattern, not the symptom).
 * OWNS      PA one sentence or money format written in two files · PB a list cut narrower than its headline · PC one function asking for two as-at days · PD an id shown where words belong
 * CALLED BY .github/workflows/ci.yml (the web guards step) · node tests/patterns-guard.test.cjs
 * FLOW      tests/support/pattern-scan.cjs (the shapes) ──▶ every occurrence in public/app ──▶ compared with tests/patterns-known.json (a verdict each) ──▶ a NEW one, or a listed one that is gone, fails
 * CARD      capability/patterns · PM/sim-year/PATTERNS-2026-11-29.md · api twin: chitbridge-api tests/patterns-guard.test.cjs
 * FAILS WHEN  a sentence a person reads is typed whole in a second file (import the one constant) · money is formatted by hand (use fmtMoney / bkMoney) · a list is cut beside a money figure without the remainder · two as-at days in one function · a name falls back to its id.
 *             Fix the occurrence, or list it with a verdict and a reason. Never raise a count.
 */
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const scan = require('./support/pattern-scan.cjs');
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; } };

/* 1 · hostile fixtures: each shape must catch its own pattern before the scan is trusted on the real tree */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'patw-'));
fs.mkdirSync(path.join(tmp, 'public', 'app'), { recursive: true });
const app = (name, text) => fs.writeFileSync(path.join(tmp, 'public', 'app', name), text);
app('a.js', "var a = 'That file could not be read as a statement.';\nfunction money(x) { return x.toFixed(2); }\nfunction cut(r) { return { owed_minor: 5, bills: r.slice(0, 20) }; }\nasync function sides() { await api('tb', { query: { asOf: today } });\nawait api('tb', { query: { asOf: stmtEnd } }); }\nfunction who(p) { return esc(p.name || p.party_id); }");
app('b.js', "var b = 'That file could not be read as a statement.';");
t('PA catches one sentence in two files and money by hand', () => assert.deepStrictEqual(scan.scanPA(tmp).map((h) => h.text.split(':')[0]), ['money by hand', 'sentence in two files', 'sentence in two files']));
t('PB catches a list cut beside a money figure', () => assert.strictEqual(scan.scanPB(tmp).length, 1));
t('PC catches two as-at days in one function', () => assert.strictEqual(scan.scanPC(tmp).length, 1));
t('PD catches a name that falls back to its id', () => assert.strictEqual(scan.scanPD(tmp).length, 1));
fs.rmSync(tmp, { recursive: true, force: true });

/* 2 · the real tree against the list */
const known = JSON.parse(fs.readFileSync(path.join(__dirname, 'patterns-known.json'), 'utf8')).entries;
const VERDICT = /^(SAME FAULT|FINE|COVERED BY PR #\d+)$/;
t('every listed occurrence has a verdict, a place (circle cell or OUTSIDE) and a reason', () => {
  assert.deepStrictEqual(known.filter((e) => !e.fp || !VERDICT.test(e.verdict) || !e.where || !e.why).map((e) => e.fp), []);
});
const now = scan.scanAll(scan.ROOT).map(scan.fingerprint);
const listed = new Set(known.map((e) => e.fp));
t('no NEW occurrence of a pattern (fix it with one reader, or list it with a verdict and a reason)', () => {
  assert.deepStrictEqual(now.filter((fp) => !listed.has(fp)), []);
});
t('no listed occurrence is gone (it was fixed: delete its line so the list only shrinks)', () => {
  const seen = new Set(now);
  assert.deepStrictEqual(known.filter((e) => !seen.has(e.fp)).map((e) => e.fp), []);
});
const SAME_FAULT_MAX = 26; /* lower it when an occurrence is fixed; never raise it without a reason in the PR */
t('the SAME FAULT count is on record', () => assert.ok(known.filter((e) => e.verdict === 'SAME FAULT').length <= SAME_FAULT_MAX));
console.log(process.exitCode ? 'patterns FAILED' : 'patterns ok (' + pass + ' checks; ' + known.length + ' listed, ' + known.filter((e) => e.verdict === 'SAME FAULT').length + ' still to fix)');
