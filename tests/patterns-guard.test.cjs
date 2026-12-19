'use strict';
/**
 * tests/patterns-guard.test.cjs (web) — the four root-cause patterns of the AU R8 walk have ONE enforcer each (the owner 29 Nov 2026: the pattern, not the symptom).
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
const SAME_FAULT_MAX = 6; /* lower it when an occurrence is fixed; never raise it without a reason in the PR */
t('the SAME FAULT count is on record', () => assert.ok(known.filter((e) => e.verdict === 'SAME FAULT').length <= SAME_FAULT_MAX));
/* 3 · P-F (counts that do not partition): a strip of tabs or chips must hold every row exactly once, so its parts add up to All.
   Not a code shape: a PROPERTY over each circle strip's builder, with one fixture row per value the row's vocabulary can take (and each pair), so a status added later with no chip fails here.
   Add a strip = one entry in STRIPS (name, the vocabulary, build(rows) -> chips, holds(chip, row)). Strips not unit-reachable yet are listed in PM/patterns (one backlog line each). */
const partitionFaults = (rows, chips, holds) => rows.filter((row) => chips.filter((chip) => holds(chip, row)).length !== 1).map((row) => JSON.stringify(row));
t('P-F hostile: a builder that forgets a value is caught, one that covers all is quiet', () => {
  const rows = [{ v: 'a' }, { v: 'b' }, { v: 'c' }];
  assert.deepStrictEqual(partitionFaults(rows, [{ v: 'a' }, { v: 'b' }], (chip, row) => chip.v === row.v), ['{"v":"c"}']);
  assert.deepStrictEqual(partitionFaults(rows, [{ v: 'a' }, { v: 'b' }, { v: 'c' }], (chip, row) => chip.v === row.v), []);
});
const STRIPS = [{
  name: 'bank statement lines: status chips (public/app/bank-lines.js, AU-C1/C2)',
  load() {
    globalThis.esc = (text) => String(text); globalThis.CBLabKit = { statusIcon: () => '' }; globalThis.CBBankPreview = { dateText: (d) => d };
    let seen = null;
    globalThis.CBList = { reset() {}, mount: (host, opts) => { seen = opts; return { open() {}, refresh() {} }; } };
    const Lines = require('../public/app/bank-lines.js');
    return { vocabulary: Object.keys(Lines.STATUS), build: (rows) => { Lines.mount({}, { key: 'k', rows: () => rows, fmt: String }); return seen.views.items.filter((chip) => chip.key !== 'all'); }, holds: (chip, row) => !chip.filt.status || chip.filt.status === row.status };
  }
}];
STRIPS.forEach((strip) => t('P-F ' + strip.name + ': every value sits in exactly one chip (the chips add up to All)', () => {
  const kit = strip.load();
  const one = (value) => ({ id: value, status: value, date: '2026-10-01' });
  const rows = kit.vocabulary.map(one);
  assert.ok(rows.length >= 5, 'the vocabulary was read from the module');
  assert.deepStrictEqual(partitionFaults(rows, kit.build(rows), kit.holds), []);
  kit.vocabulary.forEach((value) => { const pair = [one(value), one('in')]; assert.deepStrictEqual(partitionFaults(pair, kit.build(pair), kit.holds), [], value); });
}));
/* 4 · P-M (state not carried across a control or the address): a PROPERTY over the firm's address writer and reader (books-acting.js, AU circle seats auditor + adviser).
   Whatever the firm was reading (view, fy or from/to) rides the address to every tab and back; changing the tab (the other control) keeps it, and the seat and store survive the round trip.
   Add a carrier = one entry in CARRIERS. Controls that keep state outside an address are checked by the e2e walks (backlog: PM/area-queue/screens.md, P-M). */
const CARRIERS = [{
  name: 'firm address: store + seat + tab + carried view/period (public/app/books-acting.js)',
  check(kit) {
    require('../public/app/books-acting.js');
    const A = kit || globalThis.CBBooksActing, store = { id: 'ent-1', name: 'Moonee' };
    const carries = ['', '?view=pl', '?view=bs&fy=2027', '?from=2026-07-01&to=2026-09-30', '?view=tb&fy=2027&from=2026-07-01&to=2026-09-30'];
    const bad = [];
    ['auditor', 'adviser'].forEach((role) => ['bank', 'daybook', 'tb', 'gstclose', 'lock'].forEach((tab) => carries.forEach((search) => {
      const carry = A.carriedOf(search), address = A.auditAddressOf(store, tab, carry, role);
      const query = '?' + address.split('#')[0].split('?')[1], entered = A.fromAddress(query);
      if (A.carriedOf(query) !== carry) bad.push(role + '/' + tab + '/' + search + ': the carried view or period was dropped');
      if (address.split('#')[1] !== '/' + tab) bad.push(role + '/' + tab + ': the tab left the address');
      if (!entered || entered.store.id !== store.id) bad.push(role + '/' + tab + ': the store left the address');
      if (entered && entered.seatNamed !== true) bad.push(role + '/' + tab + ': the seat left the address');
      ['bank', 'daybook'].forEach((other) => { if (A.auditAddressOf(store, other, carry, role).split('#')[0] !== address.split('#')[0]) bad.push(role + ': changing the tab changed the carried state'); });
    })));
    return bad;
  }
}];
t('P-M hostile: a writer that drops the carried state is caught', () => {
  const real = (require('../public/app/books-acting.js'), globalThis.CBBooksActing);
  const dropping = Object.assign({}, real, { auditAddressOf: (store, tab, carry, role) => real.auditAddressOf(store, tab, '', role) });
  assert.ok(CARRIERS[0].check(dropping).length > 0);
});
CARRIERS.forEach((carrier) => t('P-M ' + carrier.name, () => assert.deepStrictEqual(carrier.check(), [])));
console.log(process.exitCode ? 'patterns FAILED' : 'patterns ok (' + pass + ' checks; ' + known.length + ' listed, ' + known.filter((e) => e.verdict === 'SAME FAULT').length + ' still to fix)');
