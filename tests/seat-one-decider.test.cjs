'use strict';
/**
 * tests/seat-one-decider.test.cjs — PATTERN P-E "a second decider behind a shared gate", the WEB side (PATTERNS-2026-11-29): who the seat is, and what it may do, is asked of ONE source, never re-worked per screen.
 * OWNS      the guard: no direct role comparison in public/app outside the shared sources (books-acting.js, role-names.js, edition.js, signin-session.js), except the listed ones with a verdict. The list only shrinks.
 *           The shared askers: CBBooksActing.isAdviser / seatRefusal / ownerChores · bkIsOwner · bkReadOnlySeat · CBBankPost.ownerRefusal (who may post a bank line) · edition.seatNow (the api's /me seat abilities).
 * CALLED BY .github/workflows/ci.yml (offline guards) · node tests/seat-one-decider.test.cjs
 * FLOW      tests/support/seat-scan.cjs (the shape) ──▶ every occurrence ──▶ compared with tests/seat-known.json (a verdict each) ──▶ a NEW one, or a listed one that is gone, fails
 * CARD      capability/patterns · PM/sim-year/PATTERNS-2026-11-29.md (P-E) · api twin: the in-body seat guard + lib/seat-abilities
 * FAILS WHEN  a screen compares a role by hand (fix: ask the shared source, or list it with a verdict and a reason; never raise the count) · the post decision of the bank lock band is worked out a second time.
 */
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const scan = require('./support/seat-scan.cjs');
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; } };
/* 1 · hostile fixture: the shape must catch its own pattern before the scan is trusted on the real tree */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pate-'));
fs.mkdirSync(path.join(tmp, 'public', 'app'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'public', 'app', 'a.js'), "function mayPost(s) { return s.role === 'adviser' && s.posts; }\nfunction fine() { return CBBooksActing.isAdviser() && bkIsOwner(); }\nvar own = SESSION.role === 'entity';\n// if (x.role === 'owner') in a comment\n");
fs.writeFileSync(path.join(tmp, 'public', 'app', 'books-acting.js'), "function isAdviser() { return context.role === 'adviser'; }\n");
t('PE catches a hand-made role comparison, not a question to the source, a comment, or the source itself', () => assert.strictEqual(scan.scanSeat(tmp).length, 2));
fs.rmSync(tmp, { recursive: true, force: true });
/* 2 · the real tree against the list */
const known = JSON.parse(fs.readFileSync(path.join(__dirname, 'seat-known.json'), 'utf8')).entries;
const VERDICT = /^(SAME FAULT|FINE|COVERED BY PR #\d+)$/;
t('every listed occurrence has a verdict, a place (circle cell or OUTSIDE) and a reason', () => assert.deepStrictEqual(known.filter((e) => !e.fp || !VERDICT.test(e.verdict) || !e.where || !e.why).map((e) => e.fp), []));
const now = scan.scanSeat(scan.ROOT).map(scan.fingerprint), listed = new Set(known.map((e) => e.fp));
t('no NEW hand-made seat decision (ask the shared source, or list it with a verdict and a reason)', () => assert.deepStrictEqual(now.filter((fp) => !listed.has(fp)), []));
t('no listed occurrence is gone (it was fixed: delete its line so the list only shrinks)', () => { const seen = new Set(now); assert.deepStrictEqual(known.filter((e) => !seen.has(e.fp)).map((e) => e.fp), []); });
const SAME_FAULT_MAX = 4; /* all OUTSIDE the circle (Settings x2, the viewer login, Network); lower it when one is fixed, never raise it */
t('the SAME FAULT count is on record, and none of them is in the circle', () => { const bad = known.filter((e) => e.verdict === 'SAME FAULT'); assert.ok(bad.length <= SAME_FAULT_MAX); assert.deepStrictEqual(bad.filter((e) => !/^OUTSIDE/.test(e.where)).map((e) => e.fp), []); });
/* 3 · the one decider of "may post a bank line": the lock band asks the adapter, it does not re-work the rule */
t('the bank lock band asks CBBankPost.ownerRefusal for who may post', () => {
  const src = fs.readFileSync(path.join(scan.ROOT, 'public', 'app', 'cap-bank-sheet-lock.js'), 'utf8');
  assert.ok(/CBBankPost\.ownerRefusal\(signedIn\)/.test(src), 'mayPost must come from CBBankPost.ownerRefusal');
  assert.ok(!/role === 'bookkeeper'/.test(src) && !/role === 'adviser'/.test(src), 'the band must not compare the adviser or Bookkeeper role itself');
});
console.log(process.exitCode ? 'seat-one-decider FAILED' : 'seat-one-decider ok (' + pass + ' checks; ' + known.length + ' listed, ' + known.filter((e) => e.verdict === 'SAME FAULT').length + ' still to fix, all outside the circle)');
